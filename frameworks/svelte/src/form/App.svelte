<script>
  import { buildForm, initialValue, sampleValue, validate } from '../../../../shared/data.js';
  import Field from './Field.svelte';

  const { sections, shipping } = buildForm();
  const mainFields = sections.flatMap((s) => s.fields);
  const allFields = [...mainFields, ...shipping];

  let values = $state(Object.fromEntries(allFields.map((f) => [f.id, initialValue(f)])));
  let shipToOther = $state(false);

  const activeFields = $derived(shipToOther ? allFields : mainFields);
  const errorCount = $derived(activeFields.filter((f) => validate(f, values[f.id]) !== '').length);
  const dirtyCount = $derived(activeFields.filter((f) => values[f.id] !== initialValue(f)).length);

  function load() {
    for (const f of allFields) values[f.id] = sampleValue(f);
  }
  function reset() {
    for (const f of allFields) values[f.id] = initialValue(f);
  }
</script>

<div class="app">
  <form class="form" novalidate onsubmit={(e) => e.preventDefault()}>
    <div class="main">
      <div class="toolbar">
        <button id="load" type="button" onclick={load}>Load record</button>
        <button id="reset" type="button" onclick={reset}>Reset</button>
      </div>
      {#each sections as section (section.title)}
        <fieldset>
          <legend>{section.title}</legend>
          {#each section.fields as field (field.id)}
            <Field {field} bind:value={values[field.id]} />
          {/each}
        </fieldset>
      {/each}
      <label class="toggle"><input id="ship-toggle" type="checkbox" bind:checked={shipToOther} /> Ship to a different address</label>
      {#if shipToOther}
        <fieldset id="shipping">
          <legend>Shipping</legend>
          {#each shipping as field (field.id)}
            <Field {field} bind:value={values[field.id]} />
          {/each}
        </fieldset>
      {/if}
    </div>
    <aside class="side">
      <p id="error-count">{errorCount} errors</p>
      <p id="dirty-count">{dirtyCount} changed</p>
      <dl class="preview">
        <dt>Name</dt>
        <dd>{values.f0}</dd>
        <dt>Email</dt>
        <dd>{values.f1}</dd>
        <dt>Choice</dt>
        <dd>{values.f3}</dd>
        <dt>Shipping</dt>
        <dd>{shipToOther ? 'yes' : 'no'}</dd>
      </dl>
    </aside>
  </form>
</div>
