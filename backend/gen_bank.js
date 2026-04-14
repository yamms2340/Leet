const fs = require('fs');

async function main() {
  const res = await fetch('https://leetcode.com/api/problems/algorithms/');
  const data = await res.json();
  const problems = data.stat_status_pairs;
  
  const easy = [];
  const medium = [];
  const hard = [];

  for (const p of problems) {
    if (p.paid_only) continue; // skip premium
    const difficultyLevel = p.difficulty.level; // 1: Easy, 2: Medium, 3: Hard
    const diffStr = difficultyLevel === 1 ? 'Easy' : difficultyLevel === 2 ? 'Medium' : 'Hard';
    const problemObj = {
      title: p.stat.question__title,
      slug: p.stat.question__title_slug,
      difficulty: diffStr
    };
    if (difficultyLevel === 1 && easy.length < 150) easy.push(problemObj);
    else if (difficultyLevel === 2 && medium.length < 150) medium.push(problemObj);
    else if (difficultyLevel === 3 && hard.length < 150) hard.push(problemObj);
  }

  const jsContent = `const problemBank = {
  Easy: ${JSON.stringify(easy, null, 4)},
  Medium: ${JSON.stringify(medium, null, 4)},
  Hard: ${JSON.stringify(hard, null, 4)}
};

function getRandomProblems(difficulty, count, shuffle = true) {
  let pool = [];
  if (difficulty === 'Mix') {
    pool = [...problemBank.Easy, ...problemBank.Medium, ...problemBank.Hard];
  } else {
    pool = [...(problemBank[difficulty] || problemBank.Medium)];
  }

  // Shuffle pool if requested (default is true)
  if (shuffle) {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  }

  return pool.slice(0, count).map((p, i) => ({
    id: \`Q\${i+1}\`,
    title: p.title,
    slug: p.slug,
    difficulty: p.difficulty
  }));
}

module.exports = { problemBank, getRandomProblems };
`;

  fs.writeFileSync('c:\\Leet\\backend\\problemBank.js', jsContent);
  console.log('Successfully generated problemBank.js with more problems and a shuffle option!');
}

main().catch(console.error);
