<script setup>
import { computed, reactive, ref } from 'vue';
import { buildForm, initialValue, sampleValue, validate } from '../../../../shared/data.js';
import Field from './Field.vue';

const { sections, shipping } = buildForm();
const mainFields = sections.flatMap((s) => s.fields);
const allFields = [...mainFields, ...shipping];

const values = reactive(Object.fromEntries(allFields.map((f) => [f.id, initialValue(f)])));
const shipToOther = ref(false);

const activeFields = computed(() => (shipToOther.value ? allFields : mainFields));
const errorCount = computed(() => activeFields.value.filter((f) => validate(f, values[f.id]) !== '').length);
const dirtyCount = computed(() => activeFields.value.filter((f) => values[f.id] !== initialValue(f)).length);

function load() {
  for (const f of allFields) values[f.id] = sampleValue(f);
}
function reset() {
  for (const f of allFields) values[f.id] = initialValue(f);
}
</script>

<template>
  <div class="app">
    <form class="form" novalidate @submit.prevent>
      <div class="main">
        <div class="toolbar">
          <button id="load" type="button" @click="load">Load record</button>
          <button id="reset" type="button" @click="reset">Reset</button>
        </div>
        <fieldset v-for="section in sections" :key="section.title">
          <legend>{{ section.title }}</legend>
          <Field v-for="field in section.fields" :key="field.id" v-model="values[field.id]" :field="field" />
        </fieldset>
        <label class="toggle"><input id="ship-toggle" v-model="shipToOther" type="checkbox" /> Ship to a different address</label>
        <fieldset v-if="shipToOther" id="shipping">
          <legend>Shipping</legend>
          <Field v-for="field in shipping" :key="field.id" v-model="values[field.id]" :field="field" />
        </fieldset>
      </div>
      <aside class="side">
        <p id="error-count">{{ errorCount }} errors</p>
        <p id="dirty-count">{{ dirtyCount }} changed</p>
        <dl class="preview">
          <dt>Name</dt>
          <dd>{{ values.f0 }}</dd>
          <dt>Email</dt>
          <dd>{{ values.f1 }}</dd>
          <dt>Choice</dt>
          <dd>{{ values.f3 }}</dd>
          <dt>Shipping</dt>
          <dd>{{ shipToOther ? 'yes' : 'no' }}</dd>
        </dl>
      </aside>
    </form>
  </div>
</template>
