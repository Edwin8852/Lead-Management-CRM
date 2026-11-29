import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, UserPlus, Eye, EyeOff, ShieldAlert, Mail, Phone } from 'lucide-react';
import { toast } from 'sonner';
import userService from '../../services/userService';
import { extractErrorMessage } from '../../utils/formatters';

const createUserSchema = z
  .object({
    name: z.string().trim().min(1, 'Full name is required').max(100, 'Name cannot exceed 100 characters'),
    email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
    phoneNumber: z.string().trim().max(30, 'Phone number cannot exceed 30 characters').optional().or(z.literal('')),
    credentialMode: z.enum(['invite_auto', 'manual_with_invite', 'manual_only']),
    password: z.string().optional().or(z.literal('')),
    confirmPassword: z.string().optional().or(z.literal('')),
    role: z.enum(['manager', 'sales_executive'], {
      errorMap: () => ({ message: 'Select Manager or Sales Executive' })
    }),
    managerId: z.string().optional().or(z.literal(''))
  })
  .superRefine((data, ctx) => {
    if (data.credentialMode !== 'invite_auto') {
      if (!data.password || data.password.length < 6) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Password must be at least 6 characters long',
          path: ['password']
        });
      }
      if (data.password !== data.confirmPassword) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Passwords do not match',
          path: ['confirmPassword']
        });
      }
    }
  });

const CreateUserPage = () => {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [managers, setManagers] = useState([]);

  useEffect(() => {
    userService
      .getUsers({ role: 'manager', isActive: 'true' })
      .then((res) => setManagers(res.data?.users || []))
      .catch(() => { });
  }, []);

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      name: '',
      email: '',
      phoneNumber: '',
      credentialMode: 'invite_auto',
      password: '',
      confirmPassword: '',
      role: 'sales_executive',
      managerId: ''
    }
  });

  const selectedRole = watch('role');
  const credentialMode = watch('credentialMode');

  const onSubmit = async (values) => {
    try {
      const payload = {
        name: values.name,
        email: values.email,
        phoneNumber: values.phoneNumber || '',
        role: values.role,
        sendInvitation: values.credentialMode !== 'manual_only'
      };
      if (values.credentialMode !== 'invite_auto') {
        payload.password = values.password;
      }
      if (values.role === 'sales_executive' && values.managerId) {
        payload.managerId = values.managerId;
      }

      const res = await userService.createUser(payload);
      const created = res.data || {};
      const invStatus = created.invitationStatus;

      if (invStatus?.attempted && invStatus.deliveryStatus === 'Sent') {
        toast.success(`User ${created.userCode || ''} created and invitation email sent!`);
      } else if (invStatus?.attempted && invStatus.deliveryStatus === 'Failed') {
        toast.warning(
          `User ${created.userCode || ''} created, but invitation email failed: ${invStatus.message}`
        );
      } else {
        toast.success(`User ${created.userCode || ''} created successfully`);
      }

      navigate('/admin/users');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to create user'));
    }
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <Link
        to="/admin/users"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to All Users
      </Link>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/70">
          <h2 className="text-lg font-bold text-slate-900">Add New Team Member</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Provision a Manager or Sales Executive with sequential User ID and optional invitation email
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                {...register('name')}
                placeholder="e.g. Marcus Vance"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
              {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Email Address <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                {...register('email')}
                placeholder="marcus@company.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
              {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Phone Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  {...register('phoneNumber')}
                  placeholder="+1 555 234 5678"
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>
              {errors.phoneNumber && (
                <p className="mt-1 text-xs text-rose-600">{errors.phoneNumber.message}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Assign Role <span className="text-rose-500">*</span>
              </label>
              <select
                {...register('role')}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              >
                <option value="sales_executive">Sales Executive</option>
                <option value="manager">Sales Manager</option>
              </select>
              {errors.role && <p className="mt-1 text-xs text-rose-600">{errors.role.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Onboarding &amp; Invitation <span className="text-rose-500">*</span>
              </label>
              <select
                {...register('credentialMode')}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              >
                <option value="invite_auto">Send Invitation Email (Auto Password)</option>
                <option value="manual_with_invite">Set Password + Send Invitation</option>
                <option value="manual_only">Set Password Only (No Email)</option>
              </select>
            </div>

            {credentialMode === 'invite_auto' ? (
              <div className="sm:col-span-2 p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-700">
                <Mail className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>
                  A secure temporary password will be generated on the backend and delivered to the
                  user inside their welcome invitation email along with their sequential User ID.
                </span>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      {...register('password')}
                      placeholder="Min. 6 characters"
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Confirm Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      {...register('confirmPassword')}
                      placeholder="Repeat password"
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="mt-1 text-xs text-rose-600">{errors.confirmPassword.message}</p>
                  )}
                </div>
              </>
            )}

            {selectedRole === 'sales_executive' && (
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Reporting Manager (Team Assignment)
                </label>
                <select
                  {...register('managerId')}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                >
                  <option value="">-- Unassigned (Optional) --</option>
                  {managers.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.userCode ? `${m.userCode} - ` : ''}
                      {m.name} ({m.email})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-500">
                  Assign this Sales Executive to a Manager&apos;s team so their leads and performance appear on that Manager&apos;s dashboard.
                </p>
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200 flex items-start gap-2.5 text-xs text-blue-800">
            <ShieldAlert className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <span>
              Security policy allows only one Administrator account in the system. Only Manager and
              Sales Executive accounts can be provisioned here.
            </span>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
            <Link
              to="/admin/users"
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              {isSubmitting ? 'Creating User...' : 'Create User'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateUserPage;
