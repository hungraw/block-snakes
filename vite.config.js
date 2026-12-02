// The stylesheet is small, so it goes inline: the start card paints without waiting for a second request.
export default {
  plugins: [{
    name: 'inline-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html'];
      for (const [name, file] of Object.entries(bundle)) {
        if (!name.endsWith('.css')) continue;
        html.source = html.source.replace(new RegExp(`<link rel="stylesheet"[^>]*${name}">`), `<style>${file.source}</style>`);
        delete bundle[name];
      }
    },
  }],
};
