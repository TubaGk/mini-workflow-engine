export default function JsonView({ value }) {
  if (value === null || value === undefined) {
    return <pre className="json-view json-view--empty">— boş —</pre>
  }
  return <pre className="json-view">{JSON.stringify(value, null, 2)}</pre>
}
