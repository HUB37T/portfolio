# portfolio

Source of [hub37t.dev](https://hub37t.dev): one home page and a step-by-step walkthrough for each of three projects.
Plain HTML and CSS in `site/`, dark theme, with no build step. Three scripts: `site/zoom.js` opens pictures in a pop-up, `site/bg.js` lets the network background (`site/img/bg.svg`) react to the pointer (emblems can be dragged with a mouse) and fade on scroll, and `site/game.js` is the network puzzle on the home page (check its logic with `node test_game.js`).

Project text lives in the HTML pages. It is taken from the project repositories, and the other work, experience, certificates and skills on the home page come from Hubert's CV; photos, badges and screenshots there were supplied by Hubert. Keep it that way when editing. `site/sitemap.xml` lists the pages; add new ones there.

## Preview

```sh
python -m http.server 8765 --directory site
```

## Deploy

Caddy on the server serves `/var/www/porto`. Replace `user@host` with your own, and run the two commands from the repository root.

```sh
scp -r site user@host:porto-new
```

```sh
ssh user@host "chmod -R u=rwX,go=rX porto-new && sudo rm -rf /var/www/porto.old && sudo mv /var/www/porto /var/www/porto.old && sudo mv porto-new /var/www/porto"
```

The previous version stays in `/var/www/porto.old` for rollback. The `chmod` matters when copying from Windows, otherwise the web server cannot read the folders.

Cloudflare caches CSS: when you change `style.css` or `bg.js`, raise the `?v=` number where the HTML files load it.
