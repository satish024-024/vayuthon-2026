# CUTWISE hero

Copy components/ and public/ into a React project with JSX and CSS imports (Next.js App Router or Vite). Keep public at the project root. For a subpath deployment update --cw-sheet in the stylesheet. No animation packages required.

```jsx
import CutwiseHero from "./components/CutwiseHero";

export default function Landing() {
  return (
    <main>
      <CutwiseHero />
      <section id="upload" tabIndex={-1} aria-label="Upload">
        <UploadScreen />
      </section>
    </main>
  );
}
```

Use your existing UploadScreen import and adjust relative paths. If the upload section already has the ID, add tabIndex there and omit the wrapper. Set scroll-margin-top on #upload if you have a fixed header.

The headline is artwork with an accessible h1 name. The three captions and CTA are HTML. One 1672 × 941 PNG supplies five CSS background regions. Keep its dimensions and alignment when swapping assets. The brain is illustrative. Its movement is a small planar transform.

The entrance and line run once on intersection, including when the page opens at the top. Scrolling drives the heading lift and brain transform. Reduced motion presents the finished layout immediately. At 640px and below the layout switches to alternating rows. The CTA is always available.
