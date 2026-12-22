export function load(): Promise<number> {
  return Promise.resolve(1)
}

export function run(): void {
  load()
}

export function fail(): never {
  throw 'bad'
}
