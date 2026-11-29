/**
 * Anti-repeat ShuffleBag & keyed registry.
 * Guarantees every item in a pool is seen before reshuffling, and prevents
 * back-to-back repeats across reshuffle boundaries whenever pool.length > 1.
 */
export class ShuffleBag {
  constructor(items = []) {
    this._source = Array.isArray(items) ? [...items] : [];
    this._bag = [];
    this._lastPicked = undefined;
  }

  setItems(items) {
    this._source = Array.isArray(items) ? [...items] : [];
    this._bag = [];
  }

  _refill() {
    const arr = [...this._source];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    // We pop() from the end of _bag, so arr[arr.length - 1] is the next item served.
    if (arr.length > 1 && this._lastPicked !== undefined && arr[arr.length - 1] === this._lastPicked) {
      const swapIdx = Math.floor(Math.random() * (arr.length - 1));
      [arr[swapIdx], arr[arr.length - 1]] = [arr[arr.length - 1], arr[swapIdx]];
    }
    this._bag = arr;
  }

  next(predicate = null) {
    if (this._source.length === 0) return null;
    if (this._bag.length === 0) {
      this._refill();
    }

    if (!predicate) {
      const item = this._bag.pop();
      this._lastPicked = item;
      return item;
    }

    // Search from the end of current bag for a matching item
    for (let i = this._bag.length - 1; i >= 0; i -= 1) {
      if (predicate(this._bag[i])) {
        const [picked] = this._bag.splice(i, 1);
        this._lastPicked = picked;
        return picked;
      }
    }

    // Fallback: refill full source and search again
    this._refill();
    for (let i = this._bag.length - 1; i >= 0; i -= 1) {
      if (predicate(this._bag[i])) {
        const [picked] = this._bag.splice(i, 1);
        this._lastPicked = picked;
        return picked;
      }
    }

    return null;
  }
}

export class ShuffleBagRegistry {
  constructor() {
    this._bags = new Map();
  }

  pick(key, items, predicate = null) {
    if (!items || items.length === 0) return null;
    let bag = this._bags.get(key);
    if (!bag || bag._source.length !== items.length) {
      bag = new ShuffleBag(items);
      this._bags.set(key, bag);
    }
    return bag.next(predicate);
  }
}
