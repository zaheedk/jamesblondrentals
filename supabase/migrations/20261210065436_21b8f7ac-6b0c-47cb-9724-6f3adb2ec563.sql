DROP POLICY "Authenticated users can view all articles" ON public.blog_articles;
CREATE POLICY "Admins can view all articles" ON public.blog_articles FOR SELECT TO authenticated USING (public.is_admin_user());
DROP POLICY "Authenticated users can view all articles" ON public.low_cost_rental_blogs;
CREATE POLICY "Admins can view all articles" ON public.low_cost_rental_blogs FOR SELECT TO authenticated USING (public.is_admin_user());