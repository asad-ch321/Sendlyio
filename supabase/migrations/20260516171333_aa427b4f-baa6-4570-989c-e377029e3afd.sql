CREATE POLICY "own unsubscribe_tokens select"
  ON public.unsubscribe_tokens FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "own unsubscribe_tokens insert"
  ON public.unsubscribe_tokens FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "own unsubscribe_tokens delete"
  ON public.unsubscribe_tokens FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);