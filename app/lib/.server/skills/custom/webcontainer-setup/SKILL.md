---
name: webcontainer-setup
description: Set up and optimize projects for WebContainer browser environment. Use for all custom projects.
category: platform
source: custom
---

# WebContainer Setup & Optimization

## Environment Overview
WebContainer runs Node.js directly in the browser. This creates unique constraints and opportunities.

## Key Constraints
1. **No Native Binaries**: Cannot use packages with native C/C++ bindings
2. **Limited File System**: Virtual file system with some restrictions
3. **Network Limitations**: Some network operations may be restricted
4. **Memory Constraints**: Browser memory limits apply

## Recommended Technology Stack

### Frontend Frameworks (All Work Great)
- **React**: Full support, use Vite for fast builds
- **Vue**: Excellent compatibility
- **Svelte**: Lightweight and fast
- **Vanilla JS**: Always works

### Styling Solutions
- **Tailwind CSS**: ✅ Perfect choice - no build issues
- **CSS Modules**: ✅ Works great
- **Styled Components**: ✅ Compatible
- **Vanilla CSS**: ✅ Always reliable

### Build Tools
- **Vite**: ⭐ HIGHLY RECOMMENDED - optimized for WebContainer
- **Webpack**: ✅ Works but slower
- **esbuild**: ✅ Fast and compatible

### Backend (if needed)
- **Express**: ✅ Lightweight, works perfectly
- **Fastify**: ✅ Fast and compatible
- **Avoid**: Heavy frameworks with native dependencies

## Package Selection Guidelines

### ✅ Safe Packages (Pure JavaScript)
- lodash, date-fns, axios, zod
- react, vue, svelte
- tailwindcss, postcss
- express, cors, body-parser

### ⚠️ Avoid These
- Packages with native bindings (sharp, bcrypt, sqlite3)
- Heavy ORMs (Prisma with native client)
- Packages requiring system binaries

### Alternative Solutions
- Instead of `sharp` → use browser Canvas API or CSS
- Instead of `bcrypt` → use `bcryptjs` (pure JS)
- Instead of `sqlite3` → use in-memory storage or IndexedDB

## Project Structure Best Practices

```
project/
├── index.html          # Entry point
├── package.json        # Keep dependencies minimal
├── vite.config.js      # Use Vite for optimal performance
├── src/
│   ├── main.jsx        # Application entry
│   ├── App.jsx         # Main component
│   └── components/     # Organized components
└── public/             # Static assets
```

## Performance Optimization

1. **Minimize Dependencies**: Each package adds load time
2. **Use CDN for Large Libraries**: Consider CDN links for heavy libraries
3. **Code Splitting**: Use dynamic imports for large features
4. **Lazy Loading**: Load components on demand

## Installation Commands

```bash
# Always use npm (pre-installed in WebContainer)
npm install

# Start development server
npm run dev

# Build for production
npm run build
```

## Common Issues & Solutions

### Issue: Package installation fails
**Solution**: Check if package has native dependencies, find pure JS alternative

### Issue: Build is slow
**Solution**: Switch to Vite, minimize dependencies

### Issue: Module not found
**Solution**: Ensure all imports use correct paths, check package.json

## Best Practices Summary

1. ✅ Use Vite as build tool
2. ✅ Choose pure JavaScript packages
3. ✅ Keep dependencies minimal
4. ✅ Use Tailwind CSS for styling
5. ✅ Test package compatibility before adding
6. ✅ Optimize bundle size
7. ✅ Use modern ES modules

Remember: WebContainer is powerful but has constraints. Design with these in mind for best results.
