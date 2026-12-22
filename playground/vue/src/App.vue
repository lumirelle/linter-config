<script setup lang="ts">
import { ref } from 'vue'
import GreetingCard from './components/GreetingCard.vue'
import LegacyCounter from './legacy/LegacyCounter.vue'

const name = ref<string>('playground')
</script>

<template>
  <main>
    <h1>Vue Stack example</h1>
    <GreetingCard :label="name" />
    <LegacyCounter />
  </main>
</template>
