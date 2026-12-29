// One bounded batch per render interval. Bursts overwrite the oldest entry
// without copying the entire log for each arriving message.
export class LiveBuffer<T> {
  private entries: T[] = []
  private start = 0
  private readonly capacity: number
  constructor(capacity: number) {
    if (!Number.isSafeInteger(capacity) || capacity < 1)
      throw new RangeError('Invalid buffer capacity')
    this.capacity = capacity
  }
  get length() {
    return this.entries.length
  }
  push(value: T) {
    if (this.length < this.capacity) {
      this.entries.push(value)
      return
    }
    this.entries[this.start] = value
    this.start = (this.start + 1) % this.capacity
  }
  clear() {
    this.entries = []
    this.start = 0
  }
  drain() {
    const batch =
      this.start === 0
        ? this.entries
        : this.entries
            .slice(this.start)
            .concat(this.entries.slice(0, this.start))
    this.clear()
    return batch
  }
}
export function appendLatest<T>(current: T[], batch: T[], limit: number) {
  if (batch.length >= limit)
    return batch.length === limit ? batch : batch.slice(-limit)
  const overflow = current.length + batch.length - limit
  return (overflow > 0 ? current.slice(overflow) : current).concat(batch)
}
