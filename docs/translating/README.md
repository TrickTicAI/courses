# Add an interface language

English and Hebrew messages are maintained alongside each module. A new interface language lives in one UTF-8 JSON file in `platform/i18n/languages`. Name it for its BCP 47 language code. Copy an existing file and translate its `messages` object, including the `ui` namespace. Preserve every key, interpolation variable and ICU plural branch. Keep the value of `review` set to `community` while corrections are welcome.

Run `pnpm generate` to validate all catalogs and generate the locale and message registries. A missing key fails CI. After installing the build, enable the language in **Settings → Region**, where it can also become the school default. Arabic and Hebrew use right-to-left layouts. Authors can publish different page content in each language.

Arabic, German, Spanish, French, Portuguese and Russian start from locally generated machine translations. Corrections are welcome through pull requests. Include the screen, language, current wording and suggested replacement. Keep legal text and course content in the school's own editorial workflow.
