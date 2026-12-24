# Wisdom Atlas server

Runs the app for a whole university on one computer. It works on Windows and Linux, needs no internet once installed, and keeps everything in one folder.

## Start it

1. Install [Node.js](https://nodejs.org) 22.13 or newer.
2. In the Wisdom Atlas folder, run:

   ```
   node server/server.mjs
   ```

3. Open the link shown in the window. It asks for your name, a username and a password. You are now the admin.
4. Answer three questions: the name of the university, its departments, and how students join. Your dashboard then shows what is left: invite people and offer the first topic. In **People**, make one join code for each batch and a separate one for each teacher, and choose their department.

## Let others in the university use it

At first only the server computer can open it. To open it to the university network, create `server/config.json` and start the server again:

```json
{ "HOST": "0.0.0.0", "PORT": 8080 }
```

Others then open `http://` followed by the server's address and `:8080`. You may need to allow the port in the firewall.

**Use HTTPS before real accounts are made.** Without it, anyone on the same network could read passwords. There are two ways:

- **You have a certificate:** add `"CERT": "path/to/cert.pem"` and `"CERT_KEY": "path/to/key.pem"`.
- **You already run Nginx, Caddy or IIS:** leave `HOST` as `127.0.0.1`, send requests to port 8080, and add `"TRUST_PROXY": true`. The proxy must pass on the original `Host` header and set `X-Forwarded-Proto` and `X-Forwarded-For`.

## Settings

| Name | Starts as | What it does |
|---|---|---|
| `HOST` | `127.0.0.1` | Who can connect. `0.0.0.0` means the whole network |
| `PORT` | `8080` | Port number |
| `DATA` | `server/data` | Where everything is kept |
| `MAX_FILE_MB` | `500` | Largest single file |
| `USER_SPACE_MB` | `5000` | Space for each person |

## Who can do what

| | Student | Teacher | Admin |
|---|---|---|---|
| Register for a topic, or do an idea of your own | One at a time | | |
| Give an idea for anyone to do | Up to 10 waiting | | |
| Turn an idea into a topic, or say no | | In their department | Yes |
| Offer topics, give them to students | | In their department | Yes |
| Publish and edit own work | Yes | Yes | Yes |
| Add topics and departments | | Yes | Yes |
| Verify work, ask for changes | | In their department, not their own | Yes, not their own |
| Mark rewards as given | | Only when no money is involved | Yes |
| Make codes, change roles, reset passwords | | | Yes |

A teacher without a department can do these things in every department.

## What visitors see

Anyone who can open the site sees the offered topics, their rewards and the department names, but nobody's name. Papers stay hidden until an admin allows reading without an account. An admin can also let students make their own accounts without a code.

## Rewards and costs

The app adds up what is owed and records what was paid. It does not send money. A student's costs lock once a teacher verifies the work. The amount paid is the topic's reward plus the costs with 10% added, up to the topic's highest cost.

## Unfinished writing

Unfinished work is saved on the server too, so a student can start in the lab and continue at home. Only the writer can open it.

## Backups

The server copies its database to `data/backups` once a day and keeps the newest 14. That copy is on the same disk and does not include uploaded files. Stop the server and copy the whole `data` folder to another disk regularly.

To restore, stop the server and put your copy of the `data` folder back.

## Tests

```
node --test server/test.mjs
```
