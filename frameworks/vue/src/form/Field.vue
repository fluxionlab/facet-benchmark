<script setup>
import { computed } from 'vue';
import { SELECT_OPTIONS, validate } from '../../../../shared/data.js';

const props = defineProps({ field: Object });
const model = defineModel();
const error = computed(() => validate(props.field, model.value));
</script>

<template>
  <div class="field" :class="{ invalid: error }">
    <label :for="field.id">{{ field.label }}</label>
    <select v-if="field.kind === 'select'" :id="field.id" v-model="model">
      <option v-for="[value, label] in SELECT_OPTIONS" :key="value" :value="value">{{ label }}</option>
    </select>
    <input v-else-if="field.kind === 'checkbox'" :id="field.id" v-model="model" type="checkbox" />
    <input v-else-if="field.kind === 'email'" :id="field.id" v-model="model" type="email" />
    <input v-else-if="field.kind === 'number'" :id="field.id" v-model="model" type="text" inputmode="numeric" />
    <input v-else :id="field.id" v-model="model" type="text" />
    <span v-if="error" class="error">{{ error }}</span>
  </div>
</template>
