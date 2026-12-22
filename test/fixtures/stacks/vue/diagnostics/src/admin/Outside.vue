<script lang="ts">
const value: any = 1
missingOutside()
debugger

const component = {
  watch: {
    value: (): number => 1,
  },
}

export default component
</script>

<template>
  <div>Outside the narrowed Vue scope</div>
</template>
