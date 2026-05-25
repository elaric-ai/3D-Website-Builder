---
name: responsive-web
description: Build responsive web interfaces that work seamlessly across all devices and screen sizes. Use this skill when creating landing pages, websites, or applications that need to adapt to mobile, tablet, and desktop viewports.
source: anthropic
---

This skill guides the creation of responsive web interfaces that provide excellent user experiences across all device sizes.

## Responsive Design Principles

### Mobile-First Approach
- Start with mobile layout as the base
- Progressively enhance for larger screens
- Ensure touch-friendly interactions (44px minimum tap targets)
- Optimize for thumb-zone navigation

### Breakpoint Strategy
Use these standard breakpoints:
- Mobile: 320px - 767px
- Tablet: 768px - 1023px
- Desktop: 1024px+

```css
/* Mobile first */
.container {
  padding: 1rem;
}

/* Tablet */
@media (min-width: 768px) {
  .container {
    padding: 2rem;
  }
}

/* Desktop */
@media (min-width: 1024px) {
  .container {
    padding: 3rem;
    max-width: 1200px;
    margin: 0 auto;
  }
}
```

### Flexible Layouts
- Use CSS Grid and Flexbox for fluid layouts
- Avoid fixed widths - use percentages, fr units, or auto
- Implement responsive typography with clamp() or viewport units
- Use aspect-ratio for media containers

### Performance Optimization
- Lazy load images below the fold
- Use responsive images with srcset and sizes
- Minimize layout shifts (CLS)
- Optimize for Core Web Vitals

### Testing Checklist
- Test on actual devices when possible
- Verify touch interactions work smoothly
- Check text readability at all sizes
- Ensure navigation is accessible on mobile
- Validate form inputs work on mobile keyboards
