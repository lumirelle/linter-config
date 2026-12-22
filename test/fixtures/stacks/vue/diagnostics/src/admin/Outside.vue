<script>
missingOutside()
debugger

const component = {
  watch: {
    value: () => 1,
  },
}

export default component
</script>

<template>
  <div>Outside the narrowed Vue scope</div>
</template>
