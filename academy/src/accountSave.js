// Changing a password revokes the current session. A failed sign-in afterward
// must not turn a successful save into a failed save or replay the write.
export async function saveAcademyAccount(input, { save, signIn }) {
  const saved = await save(input);
  if (!saved?.ok || !saved.username) throw new Error("บันทึกบัญชีไม่สำเร็จ");
  if (!input.password) return { username: saved.username, needsSignIn: false };

  try {
    await signIn(saved.username, input.password, input.userId);
    return { username: saved.username, needsSignIn: false };
  } catch {
    return { username: saved.username, needsSignIn: true };
  }
}
