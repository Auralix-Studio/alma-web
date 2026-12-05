# Sitio web de Alma

Portal, documentación, playground y laboratorio del lenguaje de programación **Alma**.
El compilador vive en su propio repositorio; este solo contiene el sitio estático.

## Desarrollo

```bash
npm run serve   # http://localhost:8000
npm test        # pruebas de integridad del sitio
```

`npm run cadena -- <ruta/a/alma>` regenera `js/cadena-datos.js` con un binario real del
compilador (por defecto usa `alma` del PATH). Los logotipos se editan en el repositorio
del lenguaje (`marca/`) y se copian aquí solo en SVG.

## Despliegue

`.github/workflows/pages.yml` prueba cada push y PR y publica `main` en GitHub Pages
(solo las páginas `.html`, `css/`, `js/`, `assets/`, `motor/`, `sitemap.xml` y `robots.txt`).
