import unittest, tempfile, json, os, socket
from pathlib import Path
from devctl import ready, impact, validate, regression, update_unit, resume_state, parallel_plan, recover_lock, make_id, decode_id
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
    def test_update_revision(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            folder=root/"control/design-units"; folder.mkdir(parents=True)
            p=folder/"EX-01.json"
            p.write_text(json.dumps({"schemaVersion":1,"sectionId":"EX-01","units":[{"id":"EX-01-A","sectionId":"EX-01",**node()}]}))
            self.assertEqual(update_unit(root,"EX-01-A",0,{"status":"in_progress"})["revision"],1)
            with self.assertRaises(ValueError): update_unit(root,"EX-01-A",0,{"status":"draft"})
            self.assertEqual(len(json.loads(p.read_text())["units"][0]["history"]),1)
    def test_resume_stale(self):
        nodes={"EX-A":node("draft"),"EX-B":node()}
        self.assertEqual(resume_state(nodes,{"activeUnitId":"EX-A"})["activeUnitId"],"EX-B")
    def test_parallel_scope(self):
        nodes={"EX-A":{**node(),"writePaths":["docs/a"]},"EX-B":{**node(),"writePaths":["docs/a/b"]},"EX-C":{**node(),"writePaths":["docs/c"]},"EX-D":node()}
        batches=parallel_plan(nodes)
        self.assertEqual(batches[0]["ids"],["EX-A","EX-C"])
        self.assertEqual(batches[1]["ids"],["EX-B"])
        self.assertTrue(batches[2]["exclusive"])
    def test_live_lock(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); (root/"control").mkdir()
            lock=root/"control/.devctl.lock"
            lock.write_text(json.dumps({"pid":os.getpid(),"host":socket.gethostname()}))
            with self.assertRaises(ValueError): recover_lock(root)
            self.assertTrue(lock.exists())
    def test_id_escape(self):
        self.assertEqual(decode_id(make_id("EX","A-B","%2D")),["EX","A-B","%2D"])
    def test_invalid_escape(self):
        with self.assertRaises(ValueError): decode_id("EX-A%ZZ")
if __name__ == "__main__": unittest.main()
