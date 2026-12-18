import hashlib
import json
import tomllib
import unittest
import zipfile
from pathlib import Path
HERE=Path(__file__).resolve().parents[1]
REPO=HERE.parents[1]
SITE=REPO/'data/examples/christmas-tree-coordinates' if (REPO/'lib/Noosphere/ComputationalResources.pm').is_file() else HERE/'dist'
class Package(unittest.TestCase):
    def test_hashes(self):
        p=tomllib.loads((SITE/'provenance.toml').read_text())
        for name in ('reference.csv','christmas-tree-coordinates.jl','model.js','Manifest.toml','pnpm-lock.yaml'):
            self.assertEqual(p[name.replace('-','_').replace('.','_')+'_sha256'],hashlib.sha256((HERE/name).read_bytes()).hexdigest())
        self.assertEqual(p['viewer_sha256'],hashlib.sha256((SITE/'viewer.js').read_bytes()).hexdigest())
    def test_archive(self):
        with zipfile.ZipFile(SITE/'christmas-tree-coordinates.zip') as z:
            self.assertIsNone(z.testzip())
            for n in ('index.html','viewer.js','README.md','test/model.test.mjs','Manifest.toml','THIRD-PARTY.txt','COPYING'):
                self.assertIn(n,z.namelist())
            self.assertFalse(any('node_modules' in n or 'qa/' in n for n in z.namelist()))
    def test_reference(self):
        self.assertEqual(len((SITE/'reference.csv').read_text().splitlines())-1,732)
        self.assertNotIn('NaN',(SITE/'reference.csv').read_text())
    def test_licenses_and_offline(self):
        notices=(SITE/'THIRD-PARTY.txt').read_text()
        for n in ('three@0.180.0','d3-array@','lucide@'):self.assertIn(n,notices)
        self.assertNotIn('<script src="http',(SITE/'index.html').read_text())
    def test_manifest(self):
        self.assertEqual(json.loads((HERE/'computational-resources.json').read_text()),{'schema_version':1,'resources':['christmas-tree-coordinates']})
if __name__=='__main__':unittest.main()
