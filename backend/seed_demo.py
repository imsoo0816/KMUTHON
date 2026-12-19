#!/usr/bin/env python3
"""Create an isolated SQLite demo archive from the supplied synthetic fixture."""
import argparse
import json
import re
import sqlite3
import sys
import zipfile
from collections import Counter
from pathlib import Path

BASE = Path(__file__).resolve().parent


def safe_id(value):
    if not isinstance(value, str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,200}', value):
        raise ValueError('Invalid fixture identifier')
    return value


def main():
    parser = argparse.ArgumentParser(description='Create an isolated synthetic demo database; never overwrites existing data.')
    parser.add_argument('--output', required=True, help='New directory to create for demo database and photos')
    parser.add_argument('--scenario', required=True, choices=('archive', 'camera'))
    parser.add_argument('--fixture', type=Path, default=BASE / 'fixtures' / 'catchup_dummy_data_v2.zip')
    parser.add_argument('--assets-dir', type=Path, default=BASE / 'fixtures' / 'asset59' / 'assets')
    args = parser.parse_args()
    out = Path(args.output).expanduser().absolute()
    with zipfile.ZipFile(args.fixture) as archive:
        seed_name = 'seed.json' if args.scenario == 'archive' else 'seed_camera_demo.json'
        data = json.loads(archive.read(seed_name))
        if data.get('isSynthetic') is not True or str(data.get('fixtureVersion')) != '2.0':
            raise ValueError('Only supported synthetic fixture version 2.0 can be imported')
        weeks = {safe_id(w['id']): w for w in data['weekRecords']}
        photos = []
        for photo in data['photos']:
            safe_id(photo['id'])
            if photo['weekRecordId'] not in weeks:
                raise ValueError('Photo references a missing week')
            if not re.fullmatch(r'assets/[A-Za-z0-9_-]+\.png', photo['imageKey']):
                raise ValueError('Invalid fixture image path')
            asset = args.assets_dir / Path(photo['imageKey']).name
            if not asset.is_file():
                raise ValueError(f'Fixture image is missing: {asset.name}')
            if asset.stat().st_size > 10 * 1024 * 1024:
                raise ValueError('Fixture image exceeds size limit')
            photos.append(photo)
        # Refuse existing paths, including empty directories, to protect real data.
        out.mkdir(parents=True, exist_ok=False)
        (out / 'photos').mkdir()
        db = sqlite3.connect(out / 'archive.sqlite')
        try:
            db.executescript((BASE / 'schema.sql').read_text(encoding='utf-8'))
            with db:
                user = data['user']
                db.execute('UPDATE settings SET defaultExportMethod=?,onboardingCompleted=?,displayName=? WHERE id=1', (user['defaultExportMethod'], int(user['onboardingCompleted']), user['name']))
                sem = data['semester']
                db.execute('INSERT INTO semesters VALUES(?,?,?,?,?)', (safe_id(sem['id']), sem['name'], sem['startDate'], sem['endDate'], sem['timezone']))
                for course in data['courses']:
                    db.execute('INSERT INTO courses VALUES(?,?,?)', (safe_id(course['id']), course['semesterId'], course['name']))
                for schedule in data['schedules']:
                    db.execute('INSERT INTO schedules VALUES(?,?,?,?,?)', (safe_id(schedule['id']), schedule['courseId'], schedule['weekday'], schedule['startTime'], schedule['endTime']))
                kept = set()
                for photo in photos:
                    week = weeks[photo['weekRecordId']]
                    image = (args.assets_dir / Path(photo['imageKey']).name).read_bytes()
                    if not image.startswith(b'\x89PNG\r\n\x1a\n'):
                        raise ValueError('Fixture asset is not a PNG')
                    (out / 'photos' / photo['id']).write_bytes(image)
                    db.execute('INSERT INTO photos(id,semesterId,courseId,weekNumber,capturedAt,uploadedAt,source,classification,clientRequestId,captureSessionId,mime,analysisStatus) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', (photo['id'], sem['id'], week['courseId'], week['weekNumber'], photo.get('capturedAt'), photo['uploadedAt'], photo['source'], photo['classification'], photo['clientRequestId'], photo.get('captureSessionId'), 'image/png', photo['analysisStatus']))
                    kept.add(photo['id'])
                for analysis in data['photoAnalyses']:
                    if analysis['photoId'] in kept:
                        notes = analysis.get('unreadableNotes')
                        if isinstance(notes, list):
                            notes = '\n'.join(str(note) for note in notes) or None
                        raw_text = '[시연용 예시 텍스트: 사진과 내용이 다를 수 있습니다]\n' + analysis['rawText']
                        db.execute('INSERT INTO photo_analysis VALUES(?,?,?,?,?)', (analysis['photoId'], raw_text, analysis.get('imageDescription'), notes, analysis['updatedAt']))
                original_counts = Counter(p['weekRecordId'] for p in data['photos'])
                kept_counts = Counter(p['weekRecordId'] for p in photos)
                complete_weeks = set()
                for week_id, week in weeks.items():
                    if not kept_counts[week_id]:
                        continue
                    complete = kept_counts[week_id] == original_counts[week_id]
                    content_version = week['contentVersion'] if complete else kept_counts[week_id]
                    db.execute('INSERT INTO week_versions VALUES(?,?,?)', (week['courseId'], week['weekNumber'], content_version))
                    if complete:
                        complete_weeks.add(week_id)
                for summary in data['weeklySummaries']:
                    if summary['weekRecordId'] in complete_weeks:
                        week = weeks[summary['weekRecordId']]
                        summary_text = '[시연용 예시 요약: 사진과 내용이 다를 수 있습니다]\n' + summary['text']
                        db.execute('INSERT INTO weekly_summaries VALUES(?,?,?,?,?)', (week['courseId'], week['weekNumber'], summary_text, summary['basedOnVersion'], summary['generatedAt']))
            metadata = {'isSynthetic': True, 'scenario': args.scenario, 'assetSet': 'asset59', 'demoClock': data['demoClock'], 'archiveSnapshotAt': data['archiveSnapshotAt'], 'photoCount': len(photos), 'note': 'Synthetic asset59 photos use existing example dates and text; the text may not match the images.'}
            (out / 'demo-metadata.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            print(json.dumps({'output': str(out), **metadata}, ensure_ascii=False))
        finally:
            db.close()


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, sqlite3.Error, zipfile.BadZipFile) as exc:
        print(f'Demo data creation failed: {exc}', file=sys.stderr)
        sys.exit(1)
