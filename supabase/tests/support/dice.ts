/** Random choices that are the same every time for the same seed. */
export class Dice {
  constructor(private state: number) {}

  roll(): number {
    this.state = (this.state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return this.state / 4_294_967_296;
  }

  chance(odds: number): boolean {
    return this.roll() < odds;
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.roll() * items.length)]!;
  }

  some<T>(items: readonly T[], min: number, max: number): T[] {
    const left = [...items];
    const count = Math.min(left.length, min + Math.floor(this.roll() * (max - min + 1)));
    return Array.from({ length: count }, () => {
      const index = Math.floor(this.roll() * left.length);
      return left.splice(index, 1)[0]!;
    });
  }
}
