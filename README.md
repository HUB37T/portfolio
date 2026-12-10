# portfolio

Source of [hub37t.dev](https://hub37t.dev): one home page and a step-by-step walkthrough for each of three projects.
Plain HTML, CSS and JavaScript in `site/`, with no build step.

Project text lives in `site/common.js`. It is taken from the project repositories; keep it that way when editing.

## Preview

```sh
python -m http.server 8765 --directory site
```

## Deploy

The server serves `/var/www/porto` with Caddy. Replace `user@host` with your own.
The `chmod` matters when copying from Windows, otherwise folders are not readable by the web server.

```sh
scp -r site/* user@host:/var/www/porto/
```

```sh
ssh user@host "chmod -R u=rwX,go=rX /var/www/porto"
```
