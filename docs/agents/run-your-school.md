# Let your agent run your school

Open **Developer tools → Access tokens** in your school's admin area. Give each agent its own name, choose its permissions and set an expiry date. Copy the token into your agent client's secret store when it appears. You can see the last use and revoke it from the same screen. Revocation, expiry, deactivation and a change to the account's role affect the next request.

## Connect an MCP client

Choose a remote server with **Streamable HTTP** transport. Use your school's origin followed by `/api/mcp` for its URL. Configure the Authorization header as `Bearer <your access token>`. The client negotiates protocol version `2025-06-18` and discovers the tools allowed by that token.

The following shell example uses the token already available in `COURSES_TOKEN` and the school's origin in `SCHOOL_URL`. Keep the token out of source control and client logs.

```sh
curl --fail-with-body "$SCHOOL_URL/api/mcp" \
  -H "Authorization: Bearer $COURSES_TOKEN" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"school-client","version":"1"}}}'
```

Send `notifications/initialized`, then `tools/list`. To create a draft, call `tools/call` with the following parameters.

```json
{
  "name": "create_course",
  "arguments": {
    "title": "Introduction to drawing",
    "slug": "introduction-to-drawing",
    "description": "Learn to observe shapes and shadows.",
    "locale": "en"
  }
}
```

Use the returned course ID and revision in `save_section`. Use the new revision and section ID in `save_lesson`. Each curriculum write returns the next revision. Read the course again after a stale-revision error and review concurrent edits before retrying. Quizzes have their own version. Draft editing tools work on courses in draft state.

Give the course a cover with `set_course_cover`, sending the picture in base64, and set its price with `set_course_price` (a token with the Selling permission). An amount of `"0"` makes the course free. The [school API guide](../api/school.md#set-a-cover-picture-and-a-price) lists the accepted pictures and amounts.

Review the course using `read_course`, then call `publish_course` when the owner requests publication. Set `publishLessons` to true to include the course's sections and lessons. For a deletion, refund or revocation, show the owner what will change and obtain confirmation before passing `"confirm": true`. The audit log records the token name, requested operation and outcome.

## Write with AI in the course editor

The school owner opens **Developer tools → AI connection**, chooses a provider, enters the model name and key, and saves. A compatible server takes a base URL including its API prefix, for example `http://model.internal:8000/v1` on the school's private network. Enter an empty key for a local provider that accepts unauthenticated requests. Use HTTPS for keys sent across networks.

**Verify connection** sends a short prompt to the saved model. The monthly counter includes successful verification and generation requests and the token totals reported by the provider. Months follow UTC. Disconnecting removes the saved configuration. The provider key is encrypted in the database and absent from the settings response.

In a draft course, open **Writing assistant**. Choose an outline, a lesson from notes, a quiz from a selected lesson, or a translation of the course details or an individual lesson into English or Hebrew. Review the suggested text, edit it and choose **Save reviewed draft**. Publishing is a separate action in the course editor.

The client uses the provider's configured model with the Messages or Chat Completions API. [Anthropic Messages](https://platform.claude.com/docs/en/api/messages/create) · [OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)

For scripts, event subscriptions and signature verification, see the [school API guide](../api/school.md).
