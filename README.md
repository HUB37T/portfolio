# portfolio

Source of [hub37t.dev](https://hub37t.dev): one home page and a step-by-step walkthrough for each of three projects.
Plain HTML, CSS and JavaScript in `site/`, with no build step.

Project text lives in `site/common.js`. It is taken from the project repositories; keep it that way when editing.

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

Cloudflare caches CSS and JavaScript: when you change one, raise the `?v=` number where the HTML files load it.
