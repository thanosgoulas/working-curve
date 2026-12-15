"""Tests load the example test (fixtures/example.csv) by dropping it on the window, as a user would."""
import pathlib, json
EXAMPLE = (pathlib.Path(__file__).resolve().parent / "fixtures" / "example.csv").read_text(encoding="utf-8")
def load_example(pg, text=EXAMPLE, name="Example.csv"):
    pg.evaluate("""([t, n]) => { const dt = new DataTransfer(); dt.items.add(new File([t], n, {type: 'text/csv'}));
        window.dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true})) }""", [text, name])
    pg.wait_for_timeout(400)
