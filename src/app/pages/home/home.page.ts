import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';

@Component({
  selector: 'app-home',
  templateUrl: './home.page.html',
  styleUrls: ['./home.page.scss'],
  standalone: false
})
export class HomePage implements OnInit {
  isPatientMode = false;

  constructor(
    private router: Router,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController
  ) {}

  ngOnInit() {
    this.isPatientMode = localStorage.getItem('patientMode') === 'true';
  }

  // Enable via card button
  enablePatientMode() {
    this.isPatientMode = true;
    localStorage.setItem('patientMode', 'true');
    this.presentToast('Patient Mode enabled');
  }

  // Header chip toggle behavior
  async onPatientModeToggle() {
    if (!this.isPatientMode) {
      this.enablePatientMode();
      return;
    }
    await this.promptExitPatientMode();
  }

  private async promptExitPatientMode() {
    const alert = await this.alertCtrl.create({
      header: 'Exit Patient Mode',
      message: 'Enter caregiver password to switch back to Standard mode.',
      inputs: [
        {
          name: 'pin',
          type: 'password',
          placeholder: 'Enter password',
          attributes: { maxlength: 32 }
        }
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Unlock',
          handler: (data) => this.verifyAndExitPatientMode(data?.pin)
        }
      ],
      backdropDismiss: false
    });
    await alert.present();
  }

  private async verifyAndExitPatientMode(inputPin: string) {
    const savedPin = localStorage.getItem('caregiverPin');

    if (!savedPin) {
      const alert = await this.alertCtrl.create({
        header: 'No Password Set',
        message: 'To exit Patient Mode, please set a caregiver password first in Settings.',
        buttons: [
          { text: 'Cancel', role: 'cancel' },
          {
            text: 'Go to Settings',
            handler: () => this.router.navigate(['/settings'])
          }
        ]
      });
      await alert.present();
      return false;
    }

    if (!inputPin || inputPin !== savedPin) {
      this.presentToast('Incorrect password', 'danger');
      return false;
    }

    this.isPatientMode = false;
    localStorage.setItem('patientMode', 'false');
    this.presentToast('Standard Mode enabled');
    return true;
  }

  navigateToGame(gameType: string) {
    switch (gameType) {
      case 'name-that-memory':
        this.router.navigate(['/name-that-memory-select']);
        break;
      case 'category-match':
        this.router.navigate(['/category-match']);
        break;
      case 'memory-matching':
        this.router.navigate(['/memory-matching']);
        break;
      case 'color-sequence':
        this.router.navigate(['/color-sequence']);
        break;
      default:
        console.log('Game not implemented yet:', gameType);
    }
  }

  private async presentToast(message: string, color: 'success' | 'warning' | 'danger' | 'primary' = 'primary') {
    const toast = await this.toastCtrl.create({
      message,
      duration: 1700,
      color,
      position: 'bottom'
    });
    await toast.present();
  }

  togglePatientMode() {
  this.isPatientMode = !this.isPatientMode;
  localStorage.setItem('patientMode', this.isPatientMode.toString());
  window.dispatchEvent(new CustomEvent('patientMode-changed', { detail: this.isPatientMode }));
}

}
