<script>
const title = 'Language baseline outside Vue scope'

if (title.length === 0) {
  throw new Error('Missing title')
}
</script>

<template>
  <aside>{{ title }}</aside>
</template>
