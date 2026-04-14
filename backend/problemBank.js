const problemBank = {
  Easy: [
    { title: 'Two Sum', slug: 'two-sum' },
    { title: 'Palindrome Number', slug: 'palindrome-number' },
    { title: 'Roman to Integer', slug: 'roman-to-integer' },
    { title: 'Longest Common Prefix', slug: 'longest-common-prefix' },
    { title: 'Valid Parentheses', slug: 'valid-parentheses' },
    { title: 'Merge Two Sorted Lists', slug: 'merge-two-sorted-lists' },
    { title: 'Remove Duplicates from Sorted Array', slug: 'remove-duplicates-from-sorted-array' },
    { title: 'Search Insert Position', slug: 'search-insert-position' },
    { title: 'Climbing Stairs', slug: 'climbing-stairs' },
    { title: 'Binary Tree Inorder Traversal', slug: 'binary-tree-inorder-traversal' }
  ],
  Medium: [
    { title: 'Add Two Numbers', slug: 'add-two-numbers' },
    { title: 'Longest Substring Without Repeating Characters', slug: 'longest-substring-without-repeating-characters' },
    { title: 'Longest Palindromic Substring', slug: 'longest-palindromic-substring' },
    { title: 'Zigzag Conversion', slug: 'zigzag-conversion' },
    { title: 'Reverse Integer', slug: 'reverse-integer' },
    { title: 'String to Integer (atoi)', slug: 'string-to-integer-atoi' },
    { title: 'Container With Most Water', slug: 'container-with-most-water' },
    { title: '3Sum', slug: '3sum' },
    { title: 'Letter Combinations of a Phone Number', slug: 'letter-combinations-of-a-phone-number' },
    { title: 'Remove Nth Node From End of List', slug: 'remove-nth-node-from-end-of-list' }
  ],
  Hard: [
    { title: 'Median of Two Sorted Arrays', slug: 'median-of-two-sorted-arrays' },
    { title: 'Regular Expression Matching', slug: 'regular-expression-matching' },
    { title: 'Merge k Sorted Lists', slug: 'merge-k-sorted-lists' },
    { title: 'Reverse Nodes in k-Group', slug: 'reverse-nodes-in-k-group' },
    { title: 'Substring with Concatenation of All Words', slug: 'substring-with-concatenation-of-all-words' },
    { title: 'Longest Valid Parentheses', slug: 'longest-valid-parentheses' },
    { title: 'Sudoku Solver', slug: 'sudoku-solver' },
    { title: 'First Missing Positive', slug: 'first-missing-positive' },
    { title: 'Trapping Rain Water', slug: 'trapping-rain-water' },
    { title: 'Wildcard Matching', slug: 'wildcard-matching' }
  ]
};

function getRandomProblems(difficulty, count) {
  let pool = [];
  if (difficulty === 'Mix') {
    pool = [...problemBank.Easy, ...problemBank.Medium, ...problemBank.Hard];
  } else {
    pool = [...(problemBank[difficulty] || problemBank.Medium)];
  }

  // Shuffle pool
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  return pool.slice(0, count).map((p, i) => ({
    id: `Q${i+1}`,
    title: p.title,
    slug: p.slug,
    difficulty: difficulty === 'Mix' ? 'Mixed' : difficulty
  }));
}

module.exports = { problemBank, getRandomProblems };
