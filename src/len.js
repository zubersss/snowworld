/** Length of a vector of two to four parts. Math.hypot does the same with more care, but is ten times slower and leaves garbage behind. */
export const len = (x, y, z = 0, w = 0) => Math.sqrt(x * x + y * y + z * z + w * w);
