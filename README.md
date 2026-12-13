# portfolio

Source of [hub37t.dev](https://hub37t.dev): one home page and a step-by-step walkthrough for each of three projects and for the network simulation.
Plain HTML and CSS in `site/`, dark theme. Three scripts: `site/zoom.js` opens pictures in a pop-up, `site/bg.js` lets the network background (`site/img/bg.svg`) react to the pointer (emblems can be dragged with a mouse) and fade on scroll (on the home page of a wide screen it also plays a 5G handover, with the KV cache following a phone from tower to tower; the mouse cursor, `site/img/phone.svg`, is that phone), and `site/game.js` is the network puzzle on the home page (check its logic with `node test_game.js`).

Walkthrough text lives in the HTML pages; home page text lives in the editor's content (see below). Project text is taken from the project repositories, and the other work, experience, certificates and skills on the home page come from Hubert's CV; photos, badges and screenshots there were supplied by Hubert. Keep it that way when editing. `site/sitemap.xml` lists the pages; add new ones there.

## Editing the home page

`cms/` is a one-user editor served at `/admin`: Python standard library only. It builds the home page from `cms/template.html` and a content file.

- The live content is `content.json` in `/var/lib/porto` on the server. `cms/content.json` only seeds a new installation, and `site/index.html` is that seed rendered.
- To change the layout, edit `cms/template.html` (or the render functions in `cms/porto.py`), then run `python cms/porto.py render`. Never edit `site/index.html` by hand.
- Keep the files in `site/img/` that the live content points to.
- Check with `python cms/test_porto.py`.

Try it on your own computer (log in as `admin`):

```sh
python cms/porto.py set-password --data draft/cms-data
```

```sh
python cms/porto.py serve --dev --data draft/cms-data
```

Then open <http://localhost:8001/admin/>.

## Content backup

After every save or undo, the server pushes `content.json` and `uploads/` to a private repository, with a retry every 10 minutes. The password is not included. It is one-way: do not edit or add files in that repository on GitHub, or later pushes are rejected. Check the script with `bash cms/test_backup.sh`.

Once per server, on the server, after installing the editor (below):

```sh
sudo bash /opt/porto-cms/setup-backup.sh owner/private-repo
```

Add the printed key to that repository as a deploy key with write access, then:

```sh
sudo systemctl start porto-backup
```

To restore on a new server, install the editor, then copy `content.json` and `uploads/` from a clone of the backup repository into `/var/lib/porto`, **before** running `setup-backup.sh` (and delete the old server's deploy key), then rebuild:

```sh
sudo chown -R porto:porto /var/lib/porto && sudo systemctl restart porto-admin
```

## Live Rain demo

`hub37t.dev/rain-live/` is the dashboard of MLOps-Rain-Prediction with its API and hourly pipeline on the same server, without MLflow. To install or update it, put `rain-live/install.sh` in one folder with `src/` from that repository, `models/rain-random-forest-v1/` (not in git, copied from where it was trained) and the dashboard built into `dist/` (`npx vite build --base=/rain-live/`, from PowerShell so the path is not rewritten), copy the folder to the server and run `sudo sh install.sh`. Logs: `journalctl -u rain-pipeline -u rain-api`.

## Preview

```sh
python -m http.server 8765 --directory site
```

## Deploy

Caddy on the server serves `/var/www/porto`, except the home page, `/uploads` and `/admin`, which belong to the editor. Replace `user@host` with your own, and run the two commands from the repository root.

```sh
scp -r site user@host:porto-new
```

```sh
ssh user@host "chmod -R u=rwX,go=rX porto-new && sudo rm -rf /var/www/porto.old && sudo mv /var/www/porto /var/www/porto.old && sudo mv porto-new /var/www/porto"
```

The previous version stays in `/var/www/porto.old` for rollback. The `chmod` matters when copying from Windows, otherwise the web server cannot read the folders.

Then install or update the editor, which also rebuilds the home page from the saved content:

```sh
scp -r cms user@host:porto-cms-new
```

```sh
ssh user@host "sudo bash porto-cms-new/deploy/install.sh && rm -rf porto-cms-new"
```

The first time, set the password on the server:

```sh
ssh -t user@host "sudo -u porto python3 -B /opt/porto-cms/porto.py set-password"
```

Back up the content before changing the server:

```sh
scp -r user@host:/var/lib/porto/content.json user@host:/var/lib/porto/uploads draft/backup
```

Cloudflare caches CSS: when you change `style.css` or `bg.js`, raise the `?v=` number where the HTML files load it.
