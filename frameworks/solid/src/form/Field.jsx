import { createMemo, For, Match, Show, Switch } from 'solid-js';
import { SELECT_OPTIONS, validate } from '../../../../shared/data.js';

export default function Field(props) {
  const error = createMemo(() => validate(props.field, props.value));
  const onInput = (e) => props.onChange(e.currentTarget.value);
  return (
    <div class={['field', { invalid: error() !== '' }]}>
      <label for={props.field.id}>{props.field.label}</label>
      <Switch fallback={<input id={props.field.id} type="text" value={props.value} onInput={onInput} />}>
        <Match when={props.field.kind === 'select'}>
          <select id={props.field.id} value={props.value} onChange={onInput}>
            <For each={SELECT_OPTIONS}>{([value, label]) => <option value={value}>{label}</option>}</For>
          </select>
        </Match>
        <Match when={props.field.kind === 'checkbox'}>
          <input id={props.field.id} type="checkbox" checked={props.value} onChange={(e) => props.onChange(e.currentTarget.checked)} />
        </Match>
        <Match when={props.field.kind === 'email'}>
          <input id={props.field.id} type="email" value={props.value} onInput={onInput} />
        </Match>
        <Match when={props.field.kind === 'number'}>
          <input id={props.field.id} type="text" inputmode="numeric" value={props.value} onInput={onInput} />
        </Match>
      </Switch>
      <Show when={error() !== ''}>
        <span class="error">{error()}</span>
      </Show>
    </div>
  );
}
