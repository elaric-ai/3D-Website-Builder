/**
 * Test Git Clone Functionality
 * 
 * This script tests the git clone implementation without needing WebContainer
 * It validates the URL parsing and command parsing logic
 */

// Mock parseGitHubUrl function
function parseGitHubUrl(url) {
  const patterns = [
    /github\.com\/([^\/]+)\/([^\/\.]+)(\/tree\/([^\/]+))?/,
    /github\.com\/([^\/]+)\/([^\/\.]+)\.git/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      return {
        owner: match[1],
        repo: match[2],
        branch: match[4] || 'main',
      };
    }
  }

  return null;
}

// Mock parseGitCloneCommand function
function parseGitCloneCommand(command) {
  const parts = command.trim().split(/\s+/);

  if (parts[0] !== 'git' || parts[1] !== 'clone') {
    return null;
  }

  let url = null;
  let target = null;
  let i = 2;

  while (i < parts.length) {
    const part = parts[i];

    if (part.startsWith('-')) {
      if (part === '-b' || part === '--branch' || part === '--depth') {
        i += 2;
      } else {
        i += 1;
      }
    } else if (!url) {
      url = part;
      i += 1;
    } else if (!target) {
      target = part;
      i += 1;
    } else {
      break;
    }
  }

  if (!url) {
    return null;
  }

  return { url, target: target || undefined };
}

// Test cases
const tests = [
  {
    name: 'Parse GitHub URL - basic',
    fn: () => parseGitHubUrl('https://github.com/user/repo'),
    expected: { owner: 'user', repo: 'repo', branch: 'main' },
  },
  {
    name: 'Parse GitHub URL - with .git',
    fn: () => parseGitHubUrl('https://github.com/user/repo.git'),
    expected: { owner: 'user', repo: 'repo', branch: 'main' },
  },
  {
    name: 'Parse GitHub URL - with branch',
    fn: () => parseGitHubUrl('https://github.com/user/repo/tree/develop'),
    expected: { owner: 'user', repo: 'repo', branch: 'develop' },
  },
  {
    name: 'Parse git clone command - basic',
    fn: () => parseGitCloneCommand('git clone https://github.com/user/repo'),
    expected: { url: 'https://github.com/user/repo', target: undefined },
  },
  {
    name: 'Parse git clone command - with target',
    fn: () => parseGitCloneCommand('git clone https://github.com/user/repo my-project'),
    expected: { url: 'https://github.com/user/repo', target: 'my-project' },
  },
  {
    name: 'Parse git clone command - with branch',
    fn: () => parseGitCloneCommand('git clone -b develop https://github.com/user/repo'),
    expected: { url: 'https://github.com/user/repo', target: undefined },
  },
  {
    name: 'Parse git clone command - with branch and target',
    fn: () => parseGitCloneCommand('git clone -b develop https://github.com/user/repo my-project'),
    expected: { url: 'https://github.com/user/repo', target: 'my-project' },
  },
  {
    name: 'Invalid GitHub URL',
    fn: () => parseGitHubUrl('https://example.com/user/repo'),
    expected: null,
  },
  {
    name: 'Invalid git command',
    fn: () => parseGitCloneCommand('git status'),
    expected: null,
  },
];

// Run tests
let passed = 0;
let failed = 0;

console.log('🧪 Running Git Clone Tests\n');
console.log('='.repeat(60));

tests.forEach((test) => {
  const result = test.fn();
  const isPass = JSON.stringify(result) === JSON.stringify(test.expected);

  if (isPass) {
    console.log(`✅ ${test.name}`);
    passed++;
  } else {
    console.log(`❌ ${test.name}`);
    console.log(`   Expected: ${JSON.stringify(test.expected)}`);
    console.log(`   Got:      ${JSON.stringify(result)}`);
    failed++;
  }
});

console.log('='.repeat(60));
console.log(`\n📊 Results: ${passed} passed, ${failed} failed\n`);

if (failed === 0) {
  console.log('✅ All tests passed!');
  process.exit(0);
} else {
  console.log('❌ Some tests failed');
  process.exit(1);
}
