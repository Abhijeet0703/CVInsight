import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import AdminPanel from '@/components/AdminPanel';
import { verifyAdminToken } from '@/lib/adminAuth';

export default async function AdminPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('admin_token');

  if (!verifyAdminToken(token?.value)) {
    redirect('/admin/login');
  }

  return <AdminPanel />;
}
