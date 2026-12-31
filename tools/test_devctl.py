import unittest, tempfile
from pathlib import Path
from devctl import ready, impact, validate, regression
def node(status="planned", deps=None):
    return {"status":status,"dependencies":deps or [],"artifacts":[]}
class GraphTests(unittest.TestCase):
    def test_ready(self):
        self.assertEqual(ready({"EX-A":node(),"EX-B":node(deps=["EX-A"])}),["EX-A"])
    def test_impact(self):
        self.assertEqual(impact({"EX-A":node(),"EX-B":node(deps=["EX-A"]),"EX-C":node(deps=["EX-B"])},"EX-A"),["EX-B","EX-C"])
    def test_cycle(self):
        self.assertTrue(any("cycle" in e for e in validate({"EX-A":node(deps=["EX-B"]),"EX-B":node(deps=["EX-A"])},Path("."))))
    def test_missing(self):
        self.assertTrue(validate({"EX-A":node(deps=["EX-X"])},Path(".")))
    def test_regression(self):
        before={"EX-A":{"status":"verified","checks":{"layout":"verified"},"artifacts":{"a.svg":"old"},"refs":[]}}
        after={"EX-A":{"status":"draft","checks":{"layout":"pending"},"artifacts":{"a.svg":"new"},"refs":[]}}
        self.assertEqual(len(regression(before,after)),3)
    def test_unchanged(self):
        self.assertEqual(regression({},{}),[])
if __name__ == "__main__": unittest.main()
