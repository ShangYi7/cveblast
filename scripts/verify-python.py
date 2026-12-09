"""以獨立 Python 程序唯讀重開 Native .rl，確認資料與 hash。"""
import hashlib
import json
from pathlib import Path
import relate

def verify() -> None:
    database_path = Path('data/cveblast-demo.rl')
    before = hashlib.sha256(database_path.read_bytes()).hexdigest()
    database = relate.connect(str(database_path), read_only=True)
    try:
        packages = database.execute('MATCH (p:Package) RETURN count(p) AS packages')
        rows = packages.data()
        assert rows[0]['packages'] == 84
        print(json.dumps({'packages': rows, 'hash_before': before}))
    finally:
        database.close()
    after = hashlib.sha256(database_path.read_bytes()).hexdigest()
    assert before == after

if __name__ == '__main__':
    verify()
