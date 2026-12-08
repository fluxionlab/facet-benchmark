<script>
  import { formatAmount } from '../../../../shared/data.js';

  let { row, selected, onselect, onremove } = $props();
</script>

<tr class="row" class:selected>
  <td class="c-id">{row.id}</td>
  <td class="c-name"><button class="name" type="button" onclick={() => onselect(row.id)}>{row.name}</button></td>
  <td class="c-status"><span class="badge {row.status}">{row.status}</span></td>
  <td class="c-amount">{formatAmount(row.amount)}</td>
  <td class="c-actions"><button class="remove" type="button" onclick={() => onremove(row.id)}>Remove</button></td>
</tr>
