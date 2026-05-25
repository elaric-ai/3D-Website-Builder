# Contributing to Elaric AI

Thank you for your interest in contributing to Elaric AI! We welcome contributions from the community.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Workflow](#development-workflow)
- [Coding Standards](#coding-standards)
- [Commit Guidelines](#commit-guidelines)
- [Pull Request Process](#pull-request-process)
- [Issue Guidelines](#issue-guidelines)

## Code of Conduct

By participating in this project, you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md). Please read it before contributing.

## Getting Started

1. **Fork the repository** on GitHub
2. **Clone your fork** locally:
   ```bash
   git clone https://github.com/YOUR_USERNAME/elaric-ai.git
   cd elaric-ai
   ```
3. **Install dependencies**:
   ```bash
   pnpm install
   ```
4. **Set up environment variables** (see [README.md](README.md#environment-variables-reference))
5. **Create a branch** for your changes:
   ```bash
   git checkout -b feat/your-feature-name
   ```

## Development Workflow

### Running the Development Server

```bash
pnpm dev
```

This starts the app at `http://localhost:5173`

### Running Tests

```bash
pnpm test
```

### Linting and Formatting

```bash
# Check for linting errors
pnpm lint

# Auto-fix linting issues
pnpm lint:fix

# Format code with Prettier
pnpm format
```

### Type Checking

```bash
pnpm typecheck
```

## Coding Standards

### TypeScript

- Use TypeScript for all new code
- Avoid `any` types - use proper typing
- Use interfaces for object shapes
- Export types that are used across files

### React Components

- Use functional components with hooks
- Keep components small and focused
- Extract reusable logic into custom hooks
- Use proper prop typing with TypeScript

### File Naming

- Components: `PascalCase.tsx` (e.g., `ChatInterface.tsx`)
- Utilities: `camelCase.ts` (e.g., `formatDate.ts`)
- Hooks: `use*.ts` (e.g., `useAuth.ts`)
- Types: `*.types.ts` or `types.ts`

### Code Style

We use Prettier and ESLint. The configuration is already set up:

- **Indentation**: 2 spaces
- **Quotes**: Single quotes for strings
- **Semicolons**: Yes
- **Trailing commas**: ES5 style
- **Line length**: 120 characters

Run `pnpm format` before committing.

## Commit Guidelines

We follow [Conventional Commits](https://www.conventionalcommits.org/):

### Commit Message Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types

- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting, missing semicolons, etc.)
- `refactor`: Code refactoring
- `perf`: Performance improvements
- `test`: Adding or updating tests
- `chore`: Maintenance tasks
- `ci`: CI/CD changes

### Examples

```bash
feat(chat): add voice input support

fix(auth): resolve token refresh issue

docs(readme): update installation instructions

refactor(llm): simplify streaming logic
```

## Pull Request Process

### Before Submitting

1. **Update documentation** if you've changed APIs or added features
2. **Add tests** for new functionality
3. **Run all checks**:
   ```bash
   pnpm lint
   pnpm typecheck
   pnpm test
   ```
4. **Update CHANGELOG.md** if applicable
5. **Ensure your branch is up to date** with main:
   ```bash
   git fetch upstream
   git rebase upstream/main
   ```

### PR Title

Use the same format as commit messages:

```
feat(chat): add voice input support
```

### PR Description Template

```markdown
## Description
Brief description of what this PR does

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
How has this been tested?

## Screenshots (if applicable)
Add screenshots for UI changes

## Checklist
- [ ] My code follows the project's style guidelines
- [ ] I have performed a self-review
- [ ] I have commented my code where necessary
- [ ] I have updated the documentation
- [ ] My changes generate no new warnings
- [ ] I have added tests that prove my fix/feature works
- [ ] New and existing tests pass locally
```

### Review Process

1. At least one maintainer must approve your PR
2. All CI checks must pass
3. Address any requested changes
4. Once approved, a maintainer will merge your PR

## Issue Guidelines

### Before Creating an Issue

1. **Search existing issues** to avoid duplicates
2. **Check the documentation** - your question might be answered there
3. **Try the latest version** - the issue might already be fixed

### Bug Reports

Use the bug report template and include:

- **Description**: Clear description of the bug
- **Steps to reproduce**: Detailed steps
- **Expected behavior**: What should happen
- **Actual behavior**: What actually happens
- **Environment**: OS, browser, Node version, etc.
- **Screenshots**: If applicable
- **Error logs**: Console errors or stack traces

### Feature Requests

Use the feature request template and include:

- **Problem**: What problem does this solve?
- **Proposed solution**: How should it work?
- **Alternatives**: Other solutions you've considered
- **Additional context**: Mockups, examples, etc.

### Good First Issues

Look for issues labeled `good first issue` if you're new to the project. These are typically:

- Well-defined and scoped
- Don't require deep knowledge of the codebase
- Have clear acceptance criteria

## Branch Naming

Use descriptive branch names:

```
feat/voice-input
fix/auth-token-refresh
docs/update-readme
refactor/llm-streaming
perf/optimize-rendering
```

## Project Structure

Understanding the codebase:

```
app/
├── components/          # React components
│   ├── chat/           # Chat interface components
│   ├── cloud/          # Cloud/deployment views
│   ├── editor/         # Code editor components
│   └── ui/             # Shared UI components
├── lib/
│   ├── .server/        # Server-only code
│   │   ├── llm/        # AI/LLM logic
│   │   ├── auth.server.ts
│   │   └── credits/    # Credit system
│   └── stores/         # Client state management
├── routes/             # Remix routes (API + pages)
└── types/              # TypeScript types
```

## Getting Help

- **GitHub Discussions**: Use for general questions and ideas
- **Issues**: Use for bug reports and feature requests

## Recognition

Contributors will be:

- Listed in our README
- Mentioned in release notes
- Invited to our contributors channel

Thank you for contributing to Elaric AI! 🚀
