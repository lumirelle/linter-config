<script>
  const label = 'Counter'
  let count = 0

  function increment() {
    count += 1
  }
</script>

<section>
  <h2>{label}</h2>
  <button type="button" on:click={increment}>Count: {count}</button>
</section>
