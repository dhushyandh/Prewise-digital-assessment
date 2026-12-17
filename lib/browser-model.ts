import { instructions, schema } from "./draft-schema";
import { draft } from "./workflow";
type LocalModel = {
  availability(): Promise<string>;
  create(): Promise<{
    prompt: (
      input: string,
      options: { responseConstraint: typeof schema },
    ) => Promise<string>;
    destroy(): void;
  }>;
};
function localModel() {
  return (window as Window & { LanguageModel?: LocalModel }).LanguageModel;
}
export async function installed() {
  try {
    return (await localModel()?.availability()) === "available";
  } catch {
    return false;
  }
}
export async function generateLocally(notes: string) {
  const model = localModel();
  if (!model) throw Error("The browser model is unavailable.");
  const session = await model.create();
  try {
    const answer = await session.prompt(
      instructions + "\nNotes: " + JSON.stringify(notes),
      { responseConstraint: schema },
    );
    return draft.parse(JSON.parse(answer));
  } catch {
    throw Error(
      "The browser could not extract a valid draft. Try shorter notes or enter details manually.",
    );
  } finally {
    session.destroy();
  }
}
