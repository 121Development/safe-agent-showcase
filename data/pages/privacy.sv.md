# Integritet

Det här är en demonstrationssajt. PromptInject AB är påhittat, och alla kunder, ordrar och dokument på sajten är påhittade. Sajten drivs av Erik Eliasson.

## Vad vi sparar

- Meddelandena du skickar, text du klistrar in, agentens svar och [[decision-trace|beslutsspåret]] för varje svar.
- En slumpmässig sessionsidentitet i en cookie, så att sajten vet vilket samtal som är ditt. Servern sparar bara en hash av den.
- De inställningar du väljer i demon.

Vi sparar inte din IP-adress i databasen. För begränsningen av antal meddelanden räknas en envägshash av den under några minuter och slängs sedan. Det finns ingen reklam, ingen analys av besök och ingen spårning mellan sajter.

## Varför

För att demon ska fungera, och för att vi ska kunna studera vad besökare frågar och vilka angrepp de provar. Det hjälper oss att förbättra skydden och att publicera det vi lär oss.

## Vem som behandlar uppgifterna

- **Cloudflare** driftar sajten och databasen, kör robotkontrollen och gör om text till sökvektorer.
- **Anthropic** kör AI-modellen som skriver agentens svar.
- **TypeSafe** kör Jev, som granskar meddelanden och kontrollerar svar.

Var och en får den text den behöver för sin del av ett svar.

## Hur länge

Samtal, svar och beslutsspår raderas automatiskt 30 dagar efter att samtalet började.

## Skriv inga personuppgifter

Demon behöver inga. Använd den påhittade kund du är inloggad som.

## Dina rättigheter

Du kan fråga vad som finns sparat om ditt samtal, eller be att det raderas tidigare. Kontakta Erik Eliasson på LinkedIn, länkad från [121eliasson.com](https://121eliasson.com).
