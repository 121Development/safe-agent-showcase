# Privacy

This is a demonstration site. PromptInject AB is fictional, and every customer, order and document on the site is invented. The site is run by Erik Eliasson.

## What we store

- The messages you send, any text you paste, the agent's replies and the [[decision-trace|decision trace]] for each reply.
- A random session identifier in a cookie, so the site knows which conversation is yours. Only a hash of it is stored on the server.
- The settings you choose for the demo.

We do not store your IP address in the database. For rate limits, a one-way hash of it is counted for a few minutes and then dropped. There is no advertising, no analytics and no tracking across sites.

## Why

To run the demo, and to study what visitors ask and which attacks they try, so we can improve the defences and publish what we learn.

## Who processes it

- **Cloudflare** hosts the site and the database, runs the bot check and turns text into search vectors.
- **Anthropic** runs the AI model that writes the agent's replies.
- **TypeSafe** runs Jev, which screens messages and checks replies.

Each receives the text it needs for its part of a reply.

## How long

Conversations, replies and decision traces are deleted automatically 30 days after the conversation started.

## Please do not enter personal information

The demo needs none. Use the invented customer you are logged in as.

## Your rights

You can ask what is stored about your conversation, or ask for it to be deleted earlier. Contact Erik Eliasson on LinkedIn, linked from [121eliasson.com](https://121eliasson.com).
