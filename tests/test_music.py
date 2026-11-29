"""Music Manager 2.1 .music.json sidecar and selective readonly Samba scan."""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from tempfile import TemporaryDirectory
import json

src=Path(__file__).resolve().parents[1]/'custom_components'/'hoffmann_video_ha'/'music_scanner.py'
spec=spec_from_file_location('music_scanner',src)
scanner=module_from_spec(spec);spec.loader.exec_module(scanner)

with TemporaryDirectory() as temp:
    root=Path(temp)/'Musik';mp=root/'ABBA'/'Gold';mp.mkdir(parents=True)
    for song in ('01-Dancing_Queen.mp3','02-Dancing Queen.FLAC'):
        (mp/song).write_bytes(b'FAKE AUDIO')
    sidecar={
        'format':'hoffmann-music-manager','schemaVersion':1,
        'audioFile':'01-Dancing_Queen.mp3','title':'Dancing Queen','artist':'ABBA',
        'album':'Arrival','year':1976,'genre':'Disco','dance':'Discofox',
        'bpm':101,'rating':4,'duration':223
    }
    (mp/'01-Dancing_Queen.music.json').write_text(json.dumps(sidecar),encoding='utf-8')
    (mp/'02-Dancing Queen.music.json').write_text(json.dumps({**sidecar,'audioFile':'wrong.mp3','title':'SHOULD NOT APPEAR'}))
    (mp/'._Fake.mp3').write_bytes(b'bad')
    (mp/'cover.jpg').write_bytes(b'bad')
    (mp/'Lonely.music.json').write_text(json.dumps(sidecar))
    results=scanner.scan_music(str(root),'Videorecorder/Backup/Musik')
    assert results['count']==2,results
    assert results['sidecar_count']==1,results
    x=next(t for t in results['tracks'] if t['filename']=='01-Dancing_Queen.mp3')
    assert x['title']=='Dancing Queen' and x['artist']=='ABBA' and x['album']=='Arrival',x
    assert x['dance']=='Discofox' and x['bpm']==101 and x['rating']==4,x
    assert x['media_source_id']=='media-source://media_source/local/Videorecorder/Backup/Musik/ABBA/Gold/01-Dancing_Queen.mp3'
    y=next(t for t in results['tracks'] if t['filename'].endswith('.FLAC'))
    assert y['title']!='SHOULD NOT APPEAR' and not y['has_sidecar']
    assert scanner.read_music_sidecar(mp/'01-Dancing_Queen.music.json','Wrong.mp3')=={}
    (mp/'01-Dancing_Queen.music.json').write_text('{bad json')
    assert scanner.scan_music(str(root),'Videorecorder/Backup/Musik')['sidecar_count']==0
    (mp/'01-Dancing_Queen.music.json').write_text(json.dumps({**sidecar,'rating':7}))
    assert scanner.read_music_sidecar(mp/'01-Dancing_Queen.music.json','01-Dancing_Queen.mp3')['rating']==0
    try:scanner.scan_music(str(root),'../wrong')
    except ValueError:pass
    else:raise AssertionError('Unsafe source prefix accepted')
print('OK: 2 audio files; .music.json fields, BPM, dance, 5-star rating, path and hidden file safety')
