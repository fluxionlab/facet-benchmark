import { createMemo, createSignal, createStore, For, Show } from 'solid-js';
import { buildForm, initialValue, sampleValue, validate } from '../../../../shared/data.js';
import Field from './Field.jsx';

const { sections, shipping } = buildForm();
const mainFields = sections.flatMap((s) => s.fields);
const allFields = [...mainFields, ...shipping];

export default function App() {
  const [values, setValues] = createStore(Object.fromEntries(allFields.map((f) => [f.id, initialValue(f)])));
  const [shipToOther, setShipToOther] = createSignal(false);

  const activeFields = createMemo(() => (shipToOther() ? allFields : mainFields));
  const errorCount = createMemo(() => activeFields().filter((f) => validate(f, values[f.id]) !== '').length);
  const dirtyCount = createMemo(() => activeFields().filter((f) => values[f.id] !== initialValue(f)).length);

  const setValue = (id, value) =>
    setValues((s) => {
      s[id] = value;
    });
  const load = () =>
    setValues((s) => {
      for (const f of allFields) s[f.id] = sampleValue(f);
    });
  const reset = () =>
    setValues((s) => {
      for (const f of allFields) s[f.id] = initialValue(f);
    });
  const fieldList = (fields) => (
    <For each={fields}>{(field) => <Field field={field} value={values[field.id]} onChange={(v) => setValue(field.id, v)} />}</For>
  );

  return (
    <div class="app">
      <form class="form" novalidate onSubmit={(e) => e.preventDefault()}>
        <div class="main">
          <div class="toolbar">
            <button id="load" type="button" onClick={load}>Load record</button>
            <button id="reset" type="button" onClick={reset}>Reset</button>
          </div>
          <For each={sections}>
            {(section) => (
              <fieldset>
                <legend>{section.title}</legend>
                {fieldList(section.fields)}
              </fieldset>
            )}
          </For>
          <label class="toggle">
            <input id="ship-toggle" type="checkbox" checked={shipToOther()} onChange={(e) => setShipToOther(e.currentTarget.checked)} />{' '}
            Ship to a different address
          </label>
          <Show when={shipToOther()}>
            <fieldset id="shipping">
              <legend>Shipping</legend>
              {fieldList(shipping)}
            </fieldset>
          </Show>
        </div>
        <aside class="side">
          <p id="error-count">{errorCount()} errors</p>
          <p id="dirty-count">{dirtyCount()} changed</p>
          <dl class="preview">
            <dt>Name</dt>
            <dd>{values.f0}</dd>
            <dt>Email</dt>
            <dd>{values.f1}</dd>
            <dt>Choice</dt>
            <dd>{values.f3}</dd>
            <dt>Shipping</dt>
            <dd>{shipToOther() ? 'yes' : 'no'}</dd>
          </dl>
        </aside>
      </form>
    </div>
  );
}
