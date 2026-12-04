# Installation

- Zip: `module_inbox-X.Y.Z.zip` of the [GitHub releases](https://github.com/THERSANE-DOLI/dolibarr_inbox/releases/latest),
  deployed in Setup > Modules > Deploy an external module.
- Git deployment (Plesk, `git pull`...): clone the repository in `htdocs/custom/inbox` and follow the branch that
  fits the instance:

| Branch | What it holds | Use it for |
|---|---|---|
| `stable` | the last published version (the one of the latest release) | **production** (recommended) |
| `X.Y` (`1.135`...) | one series: its release candidate, then its published versions and their fixes | a production that must stay on a series |
| `rc` | the newest series, release candidate before it is published, then its fixes | an instance that tests the next version in real use and reports what goes wrong |
| `develop` | the work in progress, with the development tools and the tests | development, or a test instance that follows the work in progress |

A given version: its tag `vX.Y.Z` (`git checkout v1.135.2`), it never moves.

`stable`, `X.Y` and `rc` only go forward, a `git pull` is always enough. As after any update of a module,
disable and enable the module again when its version changed, so that its database updates run.

## Folders dev/ and test/ of a Git deployment

`stable`, `X.Y`, `rc` and `develop` also hold `dev/` and `test/` (left out of the zip): the development
tools and the tests, not used by the module. None of their PHP files runs from the web (each one refuses anything but the
command line), but their other files (configurations of the tests, trapped mails used by the tests) should not be
readable. The setup page of the module checks it from the browser and warns only when one of them can be read.

To take them away, pick one:

- **Git clone** (`git pull` in `htdocs/custom/inbox`): in the folder of the module,
  `git sparse-checkout set --no-cone '/*' '!/dev/' '!/test/'` (Git 2.25+). Git takes them off the disk and keeps them
  off at every `git pull`; `git sparse-checkout disable` puts them back. Never delete them by hand in a clone: the
  next `git pull` that changes them would fail.
- **Copy by a deployment tool** (no `.git` in the folder of the module, Plesk...): an action after each deployment,
  in the folder of the module: `rm -rf dev test`.
- **Refused by the web server**, see below.

Requirements: Dolibarr 23+, PHP 7.4+; on Dolibarr 23 the module backportdolcontext (JavaScript context of Dolibarr 24).
Advised: the PHP extension `intl` (package php-intl). Without it the domains written with accents or letters of other
alphabets, the most deceptive imitations of a known domain, are neither recognized nor told; the setup page of the
module says so.

Files never served: the `.htaccess` of the module refuses its texts (`ChangeLog.md`, notes, lists read by PHP: `md`,
`txt`, `json`, `sh`, `yml`, `lock`...) and the folders `dev/`, `test/`, `lib/vendor/` (Apache with `AllowOverride` that
allows `Require`, as `conf/.htaccess` of Dolibarr). With nginx, write the same in the server block:

```nginx
location ~ ^/custom/inbox/(dev|test|lib/vendor)/ { deny all; }
location ~ ^/custom/inbox/.*\.(md|txt|json|sh|yml|yaml|lock|dist|log)$ { deny all; }
```

## Shared hostings: time limit of a request

Many hostings cut a request that lasts more than about 30 seconds: the browser gets an error 504 from the server in
front of PHP, while PHP may still finish the work. Inbox keeps its long work under this limit:

- a move to **another mailbox** (copy, check of the copy, removal at the source) works by calls of about 15 seconds;
  the browser sends the rest in the next call and shows the progress. Hidden setting `INBOX_MOVE_BUDGET` (seconds,
  6 to 120, default 15): lower it when the hosting cuts sooner, never above the limit of the hosting.
- a call cut all the same is never stopped between the copy and the removal at the source (no mail left twice);
  « Retry » leaves out the mails already moved.
- a 504 is told as such to the user (« the hosting cut a request that lasted too long »): look at the time limit of
  the hosting (proxy, PHP-FPM), not at the mail server.

When a mail server answers slowly (more than 2 s to connect, or more than 0.5 s to read or write each mail; hidden
settings `INBOX_SLOW_CONNECT_MS` and `INBOX_SLOW_MAIL_MS`, in milliseconds), the progress of the move says which
mailbox and how slow, with an orange dot on the reduced bar; the action goes on. When a call has no time left for one
more connection to the target, its folder is read by the next pass of the synchronisation: the mails come all the
same, but that part of the move cannot be undone.
The same figures are written in the log of Dolibarr (warning `InboxMover::move slow mail server`), with the time of
each step: the place to look is then the mail server or the network to it, not Dolibarr.
