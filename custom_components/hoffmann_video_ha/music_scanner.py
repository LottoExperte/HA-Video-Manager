"""Read-only audio catalog for Home Assistant, including Music-Manager sidecars.

Designed for Samba mounts under /media. Never modifies source files, and reads
only small .music.json files; not the audio payloads. The saved media source ID
is resolved by Home Assistant when playback begins.
"""
from __future__ import annotations

import json
import os
import re
import unicodedata
from pathlib import Path
from typing import Any

AUDIO_SUFFIXES = frozenset({
    '.mp3', '.m4a', '.aac', '.flac', '.ogg', '.oga', '.opus', '.wav',
    '.wma', '.aif', '.aiff', '.alac', '.mp2', '.mka', '.webm',
})
MAX_SIDECAR_BYTES = 256_000


def _key(text: str) -> str:
    return unicodedata.normalize('NFC', text).casefold()


def _text(data: dict, name: str, max_chars: int = 500) -> str:
    value = data.get(name, '')
    return str(value).strip()[:max_chars] if isinstance(value, (str, int, float)) else ''


def _number(data: dict, name: str, minval: float, maxval: float) -> float:
    try:
        value = float(data.get(name, 0) or 0)
        return value if minval <= value <= maxval else 0
    except (TypeError, ValueError, OverflowError):
        return 0


def read_music_sidecar(path: Path, audio_filename: str = '') -> dict[str, Any]:
    """Read Music-Manager v2.1 sidecar. Ignore unrelated/invalid JSON safely."""
    if path.is_symlink() or not path.is_file():
        return {}
    size = path.stat().st_size
    if size <= 0 or size > MAX_SIDECAR_BYTES:
        return {}
    try:
        data = json.loads(path.read_text(encoding='utf-8-sig'))
    except (ValueError, UnicodeError):
        return {}
    if not isinstance(data, dict):
        return {}
    if data.get('format') not in (None, 'hoffmann-music-manager'):
        return {}
    named_file = _text(data, 'audioFile', 1024)
    if named_file and audio_filename and _key(Path(named_file).name) != _key(audio_filename):
        return {}
    return {
        'title': _text(data, 'title'),
        'artist': _text(data, 'artist'),
        'album': _text(data, 'album'),
        'year': _text(data, 'year', 10),
        'genre': _text(data, 'genre', 100),
        'dance': _text(data, 'dance', 100),
        'bpm': round(_number(data, 'bpm', 1, 400)),
        'rating': _number(data, 'rating', 0, 5),
        'duration_seconds': round(_number(data, 'duration', 0, 360000)),
        'updated_at': _text(data, 'updatedAt', 64),
    }


def _fallback_title(stem: str) -> str:
    # Strip common track number prefix without disturbing song numbers.
    return re.sub(r'\s+', ' ', re.sub(r'^\s*\d{1,3}[ ._\-]+', '', stem.replace('_', ' '))).strip() or stem


def scan_music(root: str, source_prefix: str, max_files: int = 50000) -> dict[str, Any]:
    library_root = Path(root).resolve()
    if not library_root.is_dir():
        raise FileNotFoundError(f'Musikordner nicht gefunden oder nicht zugreifbar: {root}')
    prefix = source_prefix.replace('\\', '/').strip('/')
    if not prefix or any(s in ('', '.', '..') for s in prefix.split('/')):
        raise ValueError('Ungültiger music_source_prefix')
    tracks: list[dict[str, Any]] = []
    warnings: list[str] = []
    sidecars_used = 0

    def fail_walk(error: OSError) -> None:
        # Never replace a complete catalog with a partial Samba scan.
        raise error

    for parent, dirs, filenames in os.walk(library_root, topdown=True, followlinks=False, onerror=fail_walk):
        dirs[:] = [d for d in sorted(dirs, key=str.casefold)
                   if not d.startswith('.') and not (Path(parent) / d).is_symlink()]
        sidecars = {_key(name): name for name in filenames
                    if not name.startswith('.') and name.casefold().endswith('.music.json')}
        for filename in sorted(filenames, key=str.casefold):
            if filename.startswith('.') or Path(filename).suffix.casefold() not in AUDIO_SUFFIXES:
                continue
            path = Path(parent) / filename
            if path.is_symlink() or not path.is_file():
                continue
            try:
                size = path.stat().st_size
            except FileNotFoundError:
                continue
            if not size:
                continue
            if len(tracks) >= max_files:
                raise ValueError(f'Musik-Dateilimit ({max_files}) erreicht. max_music_files erhöhen.')
            rel = path.relative_to(library_root).as_posix()
            folder = path.parent.relative_to(library_root).as_posix()
            if folder == '.':
                folder = ''
            sidecar_name = sidecars.get(_key(path.stem + '.music.json'))
            try:
                sidecar = read_music_sidecar(Path(parent) / sidecar_name, filename) if sidecar_name else {}
            except (OSError, ValueError) as exc:
                sidecar = {}
                if len(warnings) < 8:
                    warnings.append(f'{filename}: {exc}')
            if sidecar:
                sidecars_used += 1
            segments = [seg for seg in folder.split('/') if seg]
            # Music-Manager usually has Artist / Album / track.mp3; a root
            # containing only Artist / track.mp3 is also common.
            default_artist = segments[-2] if len(segments) >= 2 else (segments[-1] if segments else '')
            default_album = segments[-1] if len(segments) >= 2 else ''
            media_path = '/'.join((prefix, rel))
            tracks.append({
                'id': media_path,
                'media_source_id': f'media-source://media_source/local/{media_path}',
                'relative_path': rel,
                'folder': folder,
                'filename': filename,
                'extension': path.suffix.casefold(),
                'size_bytes': size,
                'title': sidecar.get('title') or _fallback_title(path.stem),
                'artist': sidecar.get('artist') or default_artist,
                'album': sidecar.get('album') or default_album,
                'year': sidecar.get('year', ''),
                'genre': sidecar.get('genre', ''),
                'dance': sidecar.get('dance', ''),
                'bpm': sidecar.get('bpm', 0),
                'rating': sidecar.get('rating', 0),
                'duration_seconds': sidecar.get('duration_seconds', 0),
                'has_sidecar': bool(sidecar),
            })
    return {'tracks': tracks, 'count': len(tracks), 'sidecar_count': sidecars_used, 'errors': warnings}
