"""Hoffmann Medien-Manager V1.0.7: video + music on HA media sources."""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from pathlib import Path

import voluptuous as vol

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.storage import Store

from .scanner import scan_library
from .music_scanner import scan_music

DOMAIN = "hoffmann_video_ha"
LOGGER = logging.getLogger(__name__)
KEY_ROOT = "media_root"
KEY_PREFIX = "media_source_prefix"
KEY_MAX = "max_files"
KEY_MIN_BYTES = "min_video_bytes"
KEY_MUSIC_ROOT = "music_root"
KEY_MUSIC_PREFIX = "music_source_prefix"
KEY_MAX_MUSIC = "max_music_files"
CATALOG_SCHEMA = 5  # Preserve the proven video catalog cache
MUSIC_SCHEMA = 1

CONFIG_SCHEMA = vol.Schema({
    DOMAIN: vol.Schema({
        vol.Required(KEY_ROOT): cv.string,
        vol.Optional(KEY_MUSIC_ROOT, default=""): cv.string,
        vol.Optional(KEY_MUSIC_PREFIX, default=""): cv.string,
        vol.Optional(KEY_MAX_MUSIC, default=50000): vol.All(vol.Coerce(int), vol.Range(min=100, max=100000)),
        vol.Optional(KEY_PREFIX, default=""): cv.string,
        vol.Optional(KEY_MAX, default=50000): vol.All(vol.Coerce(int), vol.Range(min=100, max=100000)),
        vol.Optional(KEY_MIN_BYTES, default=1000000): vol.All(vol.Coerce(int), vol.Range(min=0, max=1000000000)),
    }),
}, extra=vol.ALLOW_EXTRA)


@websocket_api.websocket_command({
    vol.Required("type"): "hoffmann_video_ha/library",
    vol.Optional("refresh", default=False): bool,
})
@websocket_api.async_response
async def ws_library(hass, connection, msg) -> None:
    """Return central film catalog. WebSocket auth is handled by Home Assistant."""
    state = hass.data.get(DOMAIN)
    if not state:
        connection.send_error(msg["id"], "not_ready", "Video-Manager nicht eingerichtet")
        return
    async with state["lock"]:
        try:
            result = state.get("cache")
            if result is None and not msg["refresh"]:
                result = await state["store"].async_load()
                if result and result.get("catalog_schema") != CATALOG_SCHEMA:
                    result = None
                if result and result.get("media_root") != state["media_root"]:
                    result = None
                if result and result.get("source_prefix") != state["source_prefix"]:
                    result = None
                if result and result.get("min_video_bytes") != state["min_video_bytes"]:
                    result = None
            if result is None or msg["refresh"]:
                # Obtain the last successful catalog for a removal counter.
                # Re-scans REPLACE it; never merge old and new lists.
                previous = state.get("cache")
                if previous is None:
                    previous = await state["store"].async_load()
                old_ids = {m.get("id") for m in previous.get("movies", [])} if isinstance(previous, dict) else set()
                result = await hass.async_add_executor_job(
                    scan_library,
                    state["media_root"],
                    state["source_prefix"],
                    state["max_files"],
                    state["min_video_bytes"],
                )
                new_ids = {m.get("id") for m in result["movies"]}
                result["removed_count"] = len(old_ids - new_ids)
                result["catalog_schema"] = CATALOG_SCHEMA
                result["media_root"] = state["media_root"]
                result["source_prefix"] = state["source_prefix"]
                result["scanned_at"] = datetime.now(timezone.utc).isoformat()
                await state["store"].async_save(result)
            state["cache"] = result
            connection.send_result(msg["id"], result)
        except (OSError, ValueError) as exc:
            LOGGER.warning("Video-Manager scan failed: %s", exc)
            connection.send_error(msg["id"], "scan_failed", str(exc))
        except Exception:
            LOGGER.exception("Video-Manager: unerwarteter Scanfehler")
            connection.send_error(msg["id"], "scan_failed", "Unerwarteter Fehler; Home-Assistant-Protokoll prüfen")


@websocket_api.websocket_command({
    vol.Required("type"): "hoffmann_video_ha/music",
    vol.Optional("refresh", default=False): bool,
})
@websocket_api.async_response
async def ws_music(hass, connection, msg) -> None:
    """Authenticated music listing; never writes to media folders."""
    state = hass.data.get(DOMAIN)
    if not state:
        connection.send_error(msg["id"], "not_ready", "Medien-Manager nicht eingerichtet")
        return
    if not state.get('music_root'):
        connection.send_result(msg['id'], {'configured': False, 'tracks': [], 'count': 0})
        return
    async with state['music_lock']:
        try:
            result = state.get('music_cache')
            if result is None and not msg['refresh']:
                result = await state['music_store'].async_load()
                if result and (result.get('catalog_schema') != MUSIC_SCHEMA or
                               result.get('music_root') != state['music_root'] or
                               result.get('source_prefix') != state['music_prefix']):
                    result = None
            if result is None or msg['refresh']:
                result = await hass.async_add_executor_job(
                    scan_music, state['music_root'], state['music_prefix'], state['max_music_files']
                )
                result.update({'configured': True, 'catalog_schema': MUSIC_SCHEMA,
                               'music_root': state['music_root'],
                               'source_prefix': state['music_prefix'],
                               'scanned_at': datetime.now(timezone.utc).isoformat()})
                await state['music_store'].async_save(result)
            state['music_cache'] = result
            connection.send_result(msg['id'], result)
        except (OSError, ValueError) as exc:
            LOGGER.warning('Musikscan fehlgeschlagen: %s', exc)
            connection.send_error(msg['id'], 'scan_failed', str(exc))
        except Exception:
            LOGGER.exception('Unerwarteter Musikscan-Fehler')
            connection.send_error(msg['id'], 'scan_failed', 'Home-Assistant-Protokoll prüfen')


@websocket_api.websocket_command({
    vol.Required('type'): 'hoffmann_video_ha/playlists',
    vol.Optional('action', default='list'): vol.In([
        'list', 'create', 'rename', 'delete', 'add', 'remove', 'move', 'clear'
    ]),
    vol.Optional('playlist_id', default=''): cv.string,
    vol.Optional('name', default=''): cv.string,
    vol.Optional('track_id', default=''): cv.string,
    vol.Optional('index', default=0): vol.Coerce(int),
    vol.Optional('direction', default=0): vol.In([-1, 0, 1]),
})
@websocket_api.async_response
async def ws_playlists(hass, connection, msg) -> None:
    """Central shared playlists, protected by the HA login (no extra accounts)."""
    state = hass.data.get(DOMAIN)
    if not state:
        connection.send_error(msg['id'], 'not_ready', 'Medien-Manager nicht eingerichtet')
        return
    async with state['playlist_lock']:
        try:
            existing = await state['playlist_store'].async_load()
            if not isinstance(existing, dict) or not isinstance(existing.get('playlists'), list):
                existing = {'playlists': [{'id': 'standard', 'name': 'Playlist 1', 'track_ids': []}]}
            playlists = existing['playlists']
            action = msg['action']
            target = next((p for p in playlists if p.get('id') == msg['playlist_id']), None)
            changed = False
            if action == 'create':
                name = msg['name'].strip()[:100] or f'Playlist {len(playlists) + 1}'
                if len(playlists) >= 50:
                    raise ValueError('Maximal 50 Playlists erlaubt')
                # Timestamp ensures an identifier is unique without requiring a second account.
                from uuid import uuid4
                p = {'id': uuid4().hex, 'name': name, 'track_ids': []}
                playlists.append(p)
                changed = True
            elif action != 'list':
                if target is None:
                    raise ValueError('Playlist nicht gefunden')
                ids = target.get('track_ids')
                if not isinstance(ids, list):
                    raise ValueError('Ungültige Playlist-Daten')
                if action == 'rename':
                    name = msg['name'].strip()[:100]
                    if not name:
                        raise ValueError('Bitte einen Namen eingeben')
                    target['name'] = name
                elif action == 'delete':
                    if len(playlists) == 1:
                        raise ValueError('Mindestens eine Playlist muss erhalten bleiben')
                    playlists.remove(target)
                elif action == 'add':
                    track_id = msg['track_id']
                    if not track_id:
                        raise ValueError('Kein Musiktitel übergeben')
                    # A music catalog must exist; never accept arbitrary client-supplied paths.
                    music_catalog = state.get('music_cache') or await state['music_store'].async_load() or {}
                    known_ids = {t.get('id') for t in music_catalog.get('tracks', [])}
                    if track_id not in known_ids:
                        raise ValueError('Titel nicht im eingelesenen Musikkatalog')
                    if len(ids) >= 2000:
                        raise ValueError('Playlist ist voll (maximal 2000 Titel)')
                    ids.append(track_id)
                elif action == 'remove':
                    index = msg['index']
                    if not (0 <= index < len(ids)):
                        raise ValueError('Ungültiger Playlist-Eintrag')
                    ids.pop(index)
                elif action == 'move':
                    index, direction = msg['index'], msg['direction']
                    dest = index + direction
                    if not (0 <= index < len(ids) and 0 <= dest < len(ids)):
                        raise ValueError('Playlist-Eintrag kann nicht verschoben werden')
                    ids[index], ids[dest] = ids[dest], ids[index]
                elif action == 'clear':
                    ids.clear()
                changed = True
            if changed:
                await state['playlist_store'].async_save(existing)
            connection.send_result(msg['id'], existing)
        except (OSError, ValueError) as exc:
            connection.send_error(msg['id'], 'invalid_playlist', str(exc))
        except Exception:
            LOGGER.exception('Playlist-Fehler')
            connection.send_error(msg['id'], 'playlist_error', 'Home-Assistant-Protokoll prüfen')


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Set up panel + authenticated WS scan endpoint."""
    options = config.get(DOMAIN)
    if options is None:
        return True
    root_path = Path(options[KEY_ROOT]).expanduser()
    root = str(root_path)
    prefix = options[KEY_PREFIX].strip().replace("\\", "/").strip("/")
    if not prefix:
        try:
            prefix = root_path.relative_to("/media").as_posix()
        except ValueError:
            LOGGER.error("media_root muss unter /media liegen oder media_source_prefix ist erforderlich")
            return False
    if not prefix or any(part in (".", "..", "") for part in prefix.split("/")):
        LOGGER.error("Ungültiger media_source_prefix: %s", prefix)
        return False
    if not root_path.is_absolute():
        LOGGER.error("media_root benötigt einen absoluten Pfad, z. B. /media/Videorecorder/Backup/Video")
        return False

    music_root_text = options[KEY_MUSIC_ROOT].strip()
    music_prefix = options[KEY_MUSIC_PREFIX].strip().replace('\\', '/').strip('/')
    if music_root_text:
        music_path = Path(music_root_text).expanduser()
        if not music_path.is_absolute():
            LOGGER.error('music_root benötigt einen absoluten Pfad')
            return False
        if not music_prefix:
            try:
                music_prefix = music_path.relative_to('/media').as_posix()
            except ValueError:
                LOGGER.error('music_root muss unter /media liegen oder music_source_prefix ist erforderlich')
                return False
        if not music_prefix or any(part in ('', '.', '..') for part in music_prefix.split('/')):
            LOGGER.error('Ungültiger music_source_prefix')
            return False

    hass.data[DOMAIN] = {
        "media_root": root,
        "source_prefix": prefix,
        "max_files": options[KEY_MAX],
        "min_video_bytes": options[KEY_MIN_BYTES],
        "lock": asyncio.Lock(),
        "store": Store(hass, 1, "hoffmann_video_ha_catalog"),
        "cache": None,
        "music_root": str(music_path) if music_root_text else '',
        "music_prefix": music_prefix,
        "max_music_files": options[KEY_MAX_MUSIC],
        "music_lock": asyncio.Lock(),
        "music_store": Store(hass, 1, 'hoffmann_video_ha_music_catalog'),
        "music_cache": None,
        "playlist_lock": asyncio.Lock(),
        "playlist_store": Store(hass, 1, 'hoffmann_video_ha_playlists'),
    }

    websocket_api.async_register_command(hass, ws_library)
    websocket_api.async_register_command(hass, ws_music)
    websocket_api.async_register_command(hass, ws_playlists)
    panel_file = Path(__file__).parent / "frontend" / "panel.js"
    await hass.http.async_register_static_paths([
        StaticPathConfig("/hoffmann_video_ha/panel.js", str(panel_file), False)
    ])
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name="hoffmann-video-ha-panel",
        frontend_url_path="hoffmann-video",
        module_url="/hoffmann_video_ha/panel.js?v=1.0.7-zufallstitel-einzeln",
        sidebar_title="Medien-Manager",
        sidebar_icon="mdi:filmstrip",
        require_admin=False,
        config={},
        config_panel_domain=DOMAIN,
    )
    LOGGER.info("Hoffmann Medien-Manager aktiviert: Video=%s, Musik=%s", root, music_root_text or "nicht eingerichtet")
    return True
