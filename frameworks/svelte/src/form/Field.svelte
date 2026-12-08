<script>
  import { SELECT_OPTIONS, validate } from '../../../../shared/data.js';

  let { field, value = $bindable() } = $props();
  const error = $derived(validate(field, value));
</script>

<div class="field" class:invalid={error}>
  <label for={field.id}>{field.label}</label>
  {#if field.kind === 'select'}
    <select id={field.id} bind:value>
      {#each SELECT_OPTIONS as [optionValue, label] (optionValue)}
        <option value={optionValue}>{label}</option>
      {/each}
    </select>
  {:else if field.kind === 'checkbox'}
    <input id={field.id} type="checkbox" bind:checked={value} />
  {:else if field.kind === 'email'}
    <input id={field.id} type="email" bind:value />
  {:else if field.kind === 'number'}
    <input id={field.id} type="text" inputmode="numeric" bind:value />
  {:else}
    <input id={field.id} type="text" bind:value />
  {/if}
  {#if error}<span class="error">{error}</span>{/if}
</div>
