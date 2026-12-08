import { formatAmount } from '../../../../shared/data.js';

export default function Row(props) {
  return (
    <tr class={['row', { selected: props.selected }]}>
      <td class="c-id">{props.row.id}</td>
      <td class="c-name">
        <button class="name" type="button" onClick={() => props.onSelect(props.row.id)}>
          {props.row.name}
        </button>
      </td>
      <td class="c-status">
        <span class={['badge', props.row.status]}>{props.row.status}</span>
      </td>
      <td class="c-amount">{formatAmount(props.row.amount)}</td>
      <td class="c-actions">
        <button class="remove" type="button" onClick={() => props.onRemove(props.row.id)}>Remove</button>
      </td>
    </tr>
  );
}
