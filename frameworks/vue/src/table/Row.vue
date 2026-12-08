<script setup>
import { formatAmount } from '../../../../shared/data.js';

defineProps({ row: Object, selected: Boolean });
defineEmits(['select', 'remove']);
</script>

<template>
  <tr class="row" :class="{ selected }">
    <td class="c-id">{{ row.id }}</td>
    <td class="c-name"><button class="name" type="button" @click="$emit('select', row.id)">{{ row.name }}</button></td>
    <td class="c-status"><span class="badge" :class="row.status">{{ row.status }}</span></td>
    <td class="c-amount">{{ formatAmount(row.amount) }}</td>
    <td class="c-actions"><button class="remove" type="button" @click="$emit('remove', row.id)">Remove</button></td>
  </tr>
</template>
