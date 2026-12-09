import hashlib
import json
from pathlib import Path
import tomllib
import unittest
import zipfile
HERE=Path(__file__).resolve().parents[1]
REPO=HERE.parents[1]
SITE=REPO/'data/examples/convolution-lab' if (REPO/'lib/Noosphere/ComputationalResources.pm').is_file() else HERE/'dist'
class Package(unittest.TestCase):
    def test_hashes(self):
        p=tomllib.loads((SITE/'provenance.toml').read_text())
        for name in ('discrete.csv','continuous.csv','convolution-lab.jl','model.js','Manifest.toml','pnpm-lock.yaml'):
            self.assertEqual(p[name.replace('-','_').replace('.','_')+'_sha256'],hashlib.sha256((HERE/name).read_bytes()).hexdigest())
        self.assertEqual(p['viewer_sha256'],hashlib.sha256((SITE/'viewer.js').read_bytes()).hexdigest())
    def test_archive(self):
        with zipfile.ZipFile(SITE/'convolution-lab.zip') as z:
            self.assertIsNone(z.testzip())
            for n in ['index.html','viewer.js','README.md','test/model.test.mjs','Manifest.toml','THIRD-PARTY.txt']:
                self.assertIn(n,z.namelist())
            self.assertFalse(any('node_modules' in n or 'qa/' in n for n in z.namelist()))
    def test_reference_sizes(self):
        self.assertEqual(len((SITE/'discrete.csv').read_text().splitlines())-1,102)
        self.assertEqual(len((SITE/'continuous.csv').read_text().splitlines())-1,972)
    def test_offline_and_license(self):
        html=(SITE/'index.html').read_text()
        self.assertNotIn('<script src="http',html)
        for p in ['fft.js@4.0.4','odex@2.0.4','d3-array@','lucide@']:
            self.assertIn(p,(SITE/'THIRD-PARTY.txt').read_text())
    def test_filebox_manifest(self):
        self.assertEqual(json.loads((HERE/'computational-resources.json').read_text()),{'schema_version':1,'resources':['convolution-lab']})
if __name__=='__main__':unittest.main()
