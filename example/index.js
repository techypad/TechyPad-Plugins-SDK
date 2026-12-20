let presses = 0;
export function onPress(context) {
  const count = ++presses;
  const label = count % 2 === 0 ? "even" : "odd";
  context.setTitle(context.actionId + count + " (" + label + ")");
}
