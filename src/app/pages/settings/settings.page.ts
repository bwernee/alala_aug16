import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import * as QRCode from 'qrcode';
import { AlertController, ToastController } from '@ionic/angular';

@Component({
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
  standalone: false
})
export class SettingsPage implements OnInit {
  userData: any = {};
  qrCodeData = '';
  qrCodeImage = '';
  showQRCode = false;

  // Caregiver password state
  hasPin = false;
  maskedPin = '—';
  saving = false;

  // Form model
  form = {
    currentPin: '',
    newPin: '',
    confirmPin: ''
  };

  // Visibility toggles
  showCurrent = false;
  showNew = false;
  showConfirm = false;

  constructor(
    private router: Router,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController
  ) {}

  ngOnInit() {
    this.loadUserData();
    this.loadPinState();
    this.generateQRData();
  }

  // ---------- Profile / QR ----------
  loadUserData() {
    const stored = localStorage.getItem('userData');
    if (stored) this.userData = JSON.parse(stored);
  }

  async generateQRData() {
    const patientProfile = {
      name: this.userData.name || 'Patient',
      email: this.userData.email || '',
      patientId: this.generatePatientId(),
      appName: 'ALALA',
      type: 'patient-profile'
    };
    this.qrCodeData = JSON.stringify(patientProfile);
    try {
      this.qrCodeImage = await QRCode.toDataURL(this.qrCodeData, {
        width: 256,
        margin: 2,
        color: { dark: '#000000', light: '#FFFFFF' }
      });
    } catch (error) {
      console.error('Error generating QR code:', error);
    }
  }

  generatePatientId(): string {
    return 'PAT-' + Date.now().toString(36).toUpperCase();
  }

  toggleQRCode() {
    this.showQRCode = !this.showQRCode;
  }

  // ---------- Caregiver Password CRUD ----------
  loadPinState() {
    const savedPin = localStorage.getItem('caregiverPin');
    this.hasPin = !!savedPin;
    this.maskedPin = this.hasPin ? this.makeMask(savedPin!.length) : '—';
  }

  makeMask(len: number) {
    const dots = Array(len).fill('•').join('');
    return len > 4 ? dots.replace(/(.{4})/g, '$1 ').trim() : dots;
  }

  async savePin() {
    if (this.saving) return;
    this.saving = true;

    const savedPin = localStorage.getItem('caregiverPin');

    // If a password exists, require the correct current password
    if (savedPin) {
      if (!this.form.currentPin) {
        await this.toast('Enter your current password', 'warning');
        this.saving = false;
        return;
      }
      if (this.form.currentPin !== savedPin) {
        await this.toast('Current password is incorrect', 'danger');
        this.saving = false;
        return;
      }
    }

    // Validate new + confirm (any characters allowed)
    if (!this.form.newPin || !this.form.confirmPin) {
      await this.toast('Enter and confirm the new password', 'warning');
      this.saving = false;
      return;
    }
    if (this.form.newPin.length < 4 || this.form.newPin.length > 32) {
      await this.toast('Password must be 4–32 characters', 'warning');
      this.saving = false;
      return;
    }
    if (this.form.newPin !== this.form.confirmPin) {
      await this.toast('New passwords do not match', 'danger');
      this.saving = false;
      return;
    }

    // Persist
    localStorage.setItem('caregiverPin', this.form.newPin);
    this.form = { currentPin: '', newPin: '', confirmPin: '' };
    this.showCurrent = this.showNew = this.showConfirm = false;

    this.loadPinState();
    await this.toast(savedPin ? 'Password updated' : 'Password set', 'success');
    this.saving = false;
  }

  async promptRemovePin() {
    const alert = await this.alertCtrl.create({
      header: 'Remove Password',
      message: 'Enter current password to remove it.',
      inputs: [{ name: 'pin', type: 'password', placeholder: 'Current password' }],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Remove',
          role: 'confirm',
          handler: (data) => this.removePin(data?.pin)
        }
      ],
      backdropDismiss: false
    });
    await alert.present();
  }

  async removePin(inputPin?: string) {
    const savedPin = localStorage.getItem('caregiverPin');
    if (!savedPin) return;

    if (!inputPin || inputPin !== savedPin) {
      await this.toast('Incorrect password', 'danger');
      return false;
    }

    localStorage.removeItem('caregiverPin');
    this.loadPinState();
    await this.toast('Password removed', 'success');
    return true;
  }

  // ---------- Misc ----------
  logout() {
    localStorage.removeItem('userLoggedIn');
    localStorage.removeItem('userEmail');
    this.router.navigate(['/login']);
  }

  async clearAllData() {
    const alert = await this.alertCtrl.create({
      header: 'Clear All Data',
      message: 'Remove all flashcards and game progress? This cannot be undone.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Clear',
          role: 'destructive',
          handler: async () => {
            localStorage.removeItem('peopleCards');
            localStorage.removeItem('placesCards');
            localStorage.removeItem('objectsCards');
            localStorage.removeItem('gameSessions');
            await this.toast('All data cleared', 'success');
          }
        }
      ]
    });
    await alert.present();
  }

  private async toast(message: string, color: 'success' | 'warning' | 'danger' | 'primary' = 'primary') {
    const t = await this.toastCtrl.create({ message, duration: 1700, color, position: 'bottom' });
    await t.present();
  }
}
