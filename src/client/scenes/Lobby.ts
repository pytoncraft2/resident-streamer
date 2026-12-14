
// You can write more code here

/* START OF COMPILED CODE */

import Phaser from "phaser";
/* START-USER-IMPORTS */
import * as Colyseus from "@colyseus/sdk"
import Panel from "../utils/panel"
import Button from "../utils/bouton"
import Titre from "../utils/titre"
import { URL_WS_SERVEUR } from "../utils/serveur"
import { estPersonnageJouable, PERSONNAGES_JOUABLES, PersonnageJouable } from "../../shared/personnages"
import { canalLobby, OptionsLobby } from "../../shared/messages"
/* END-USER-IMPORTS */

export default class Lobby extends Phaser.Scene {

	constructor() {
		super("Lobby");

		/* START-USER-CTR-CODE */
		// Write your code here.
		/* END-USER-CTR-CODE */
	}

	editorCreate(): void {

		this.events.emit("scene-awake");
	}

	/* START-USER-CODE */

	// Write your code here

	client!: Colyseus.Client
	session!: string
	room!: Colyseus.Room<unknown>
	salon!: string
	personnages!: PersonnageJouable[]
	player: any
	joueursPresents!: string
	container!: Phaser.GameObjects.Container
	panelGauche: any
	listeJoueur!: Object
	/** Personnage choisi (TAB ou clic), ou aucun tant que le joueur n'a pas choisi. */
	personnageChoisie: PersonnageJouable | undefined
	boutonActivable: boolean = false
	bouton: any
	pret: boolean = false

	/** Ligne des pieds des personnages, dans le repère du jeu (1920×1080). */
	static readonly Y_PIEDS = 730
	static readonly ECART_PERSONNAGES = 200

	 init(salon: any) {
    this.salon = salon.salon
    this.personnageChoisie = estPersonnageJouable(salon.personnage) ? salon.personnage : undefined
    this.personnages = [...PERSONNAGES_JOUABLES];
  }


	  copieUrl() {
	    let url = `${window.location.protocol}//${document.location.hostname}:${document.location.port}/${this.salon}`
	    navigator.clipboard.writeText(url).then(function() {
	    }, function() {
	    });
	  }



	  /**
	   * async create - Creation et Initialisation des textes, liste d'images de personnages
	   * et activation de l'ineraction avec Phaser
	   */
	  async create() {
			this.editorCreate();

			var iterateJoueur = -1;
	    const self = this;
			let keyObj = this.input.keyboard!.addKey('TAB');  // Get key object
			let confirme = this.input.keyboard!.addKey('ENTER');  // Get key object

			// Tout est placé dans le repère du jeu (1920×1080) que Phaser met à l'échelle de la fenêtre,
			// plein écran compris ; jamais d'après window.innerWidth/innerHeight.
			const centreX = this.scale.width / 2
			const xPersonnage = (idx: number) => centreX + (idx - (this.personnages.length - 1) / 2) * Lobby.ECART_PERSONNAGES

			const texteTab = this.add.text(centreX, Lobby.Y_PIEDS + 140, ['Selectionner votre personnage ! (TAB)'], { fontFamily: 'CustomFontNormal' }).setFontSize(25).setAlpha(0.5).setOrigin(0.5).setDepth(3)

			confirme.on('down', function() {
				// Entrée sans personnage choisi : rappeler la consigne au lieu de lancer une partie impossible.
				if (!self.personnageChoisie) {
					texteTab.text = 'Choisissez d\'abord un personnage (TAB ou clic) !'
					return
				}
				self.commencerJeu()
			})

			keyObj.on('down', function(_event: Phaser.Input.Keyboard.KeyboardPlugin) {

				if (self.personnages[iterateJoueur] === undefined) iterateJoueur = 0;
				else if (self.personnages.length == iterateJoueur) iterateJoueur = 0;
				else
				{
					if (self.personnages.length -1 != iterateJoueur) iterateJoueur++
					else iterateJoueur = 0
				}
				texteTab.text = self.personnages[iterateJoueur]
				self.personnageChoisie = self.personnages[iterateJoueur]

				self.tweens.add({
					targets: self.container.getByName(`${self.personnages[iterateJoueur]}`),
					alpha: 0.5,
					ease: 'Sine.inOut',
					yoyo: true,
					duration: 150,
					repeat: 1
				});

			});

	    this.panelGauche = new Panel("JOUEURS: 0/4",['Selectionner un personnage !'], this, () => {})

	    // Nom du joueur sous le personnage qu'il a choisi (index du catalogue).
	    const nomSousPersonnage = (idx: number) => self.add.text(xPersonnage(idx), Lobby.Y_PIEDS + 35, [''], { fontFamily: 'CustomFontNormal' }).setFontSize(25).setAlpha(0.5).setOrigin(0.5).setDepth(3)
	    this.listeJoueur = {
	      0: nomSousPersonnage(0),
	      1: nomSousPersonnage(1),
	      2: nomSousPersonnage(2),
	      3: nomSousPersonnage(3)
	    }
	    new Titre(centreX, 100, `Lobby : ${this.salon}`, this, () => this.copieUrl())

	    this.bouton = new Button(centreX, Lobby.Y_PIEDS + 220, 'Selectionner votre personnage !', this, () => {
	      if (self.boutonActivable) {
	        self.demandeCommencerJeu()
	      }
	    });

	    const listeIndex: any = []

	    this.container = this.add.container(0, 0);
	    await this.connexion()

	    this.personnages.forEach((element, idx) => {
	      // Pieds sur une même ligne, quelle que soit la hauteur de l'image.
	      const img = self.add.image(xPersonnage(idx), Lobby.Y_PIEDS, element + "_atlas")
	      .setOrigin(0.5, 1)
	      .setData('actif', false)
	      .setAlpha(0.8)
	      .setInteractive(({ useHandCursor: true }))
	      .on('pointerdown', function() {
	        listeIndex.push(idx)
	        self.personnageChoisie = element
	        self.container.iterate(function(el: any) {
	              el.setAlpha(0.3)
	              el.setData('actif', false)
	        });

	        canalLobby.envoyer(self.room, 'etatJoueur', {
	          pret: true,
	          indexConfirmation: idx,
	          ancienIndexConfirmation: listeIndex[listeIndex.length - 2]
	        })
					//@ts-ignore
	        this.setData('actif', true)
					//@ts-ignore
	        this.setAlpha(1)
	        ellipse.setAlpha(0.6)
	        ellipse.setData('actif', true)
	      }).on('pointerover', function() {
					//@ts-ignore
	        if (!this.getData('actif')) {
					//@ts-ignore
	          this.setAlpha(1)
	          ellipse.setAlpha(0.6)
	        }
	      }).on('pointerout', function() {
					//@ts-ignore
	        if (!this.getData('actif')) {
					//@ts-ignore
	          this.setAlpha(0.6)
	          ellipse.setAlpha(0.3)
	        }
	      })
				img.setName(element)
	      const ellipse = self.add.ellipse(img.x, Lobby.Y_PIEDS - 10, 200, 35, 0x00000).setAlpha(0.3);
	      // Dans un conteneur, seul l'ordre compte (pas setDepth) : les ombres passent sous tous les personnages.
	      this.container.addAt(ellipse, 0)
	      this.container.add(img)
	    });

	  }


	  /**
	   * async connexion - Connexion au Lobby et mise à jour des donnes selon les changement du serveur
	   */
	  async connexion() {
	    const self = this
	    this.client = new Colyseus.Client(URL_WS_SERVEUR)
	    const salon = this.salon
	    const client = this.client


	    await client
	    .joinOrCreate("lobby", { salon } satisfies OptionsLobby)
			.then((room) => {
				self.room = room
				self.session = room.sessionId

				canalLobby.ecouter(room, "commencerJeu", () => {
					self.commencerJeu()
				});

				room.onStateChange((changes: any) => {
					let joueursPresents = {}
					let contenu: any = []

					changes.joueurs.forEach((value: any, key: any) => {
						//@ts-ignore
						joueursPresents[key] = value
					})

					changes.listeJoueurIndex.forEach((listeID: string, idx: any) => {
						let obj = JSON.parse(listeID)
						for (const [key, value] of Object.entries(obj[idx])) {
							if (value) {
								//@ts-ignore
								this.listeJoueur[key].setText(value)
							} else {
								//@ts-ignore
								this.listeJoueur[key].setText('')
							}
						}
					})

					Object.keys(joueursPresents).map(val => {
						//@ts-ignore
						contenu.push(val.concat(`${joueursPresents[val].pret ? '  ✅ PRET !' : ' 🔴 CHOIX EN COURS...'} ${changes.proprietaire[0] == val ? '👑' : ''}`))
					})

					self.panelGauche.setTitre(`Joueurs : ${Object.keys(joueursPresents).length} / 4`)
					//@ts-ignore
					const tout_le_monde_est_pret = Object.keys(joueursPresents).filter((item: any) => joueursPresents[item].pret == true).length == Object.keys(joueursPresents).length; // 6

					if (tout_le_monde_est_pret)  {

						if (changes.proprietaire[0] == self.session) {
							self.boutonActivable = true;
							self.bouton.setText('Commencer la partie !')
						} else {
							self.boutonActivable = false;
							self.bouton.setText('Le proprietaire 👑 peut commencer la partie !')
						}

					} else {
						self.bouton.setText("Un joueur n'est pas prêt !")
						self.boutonActivable = false;
					}
					self.panelGauche.setContenu(contenu)
				})
			})
	    .catch((err) => {
	      console.error(err)
	    })
	  }

	  commencerJeu() {
	    this.room.leave()
	    this.scene.start('Jeu', {
	      salon: this.salon,
	      // Lancée par l'hôte sans choix de ce joueur : premier personnage du catalogue.
	      personnage: this.personnageChoisie ?? PERSONNAGES_JOUABLES[0]
	    });
	  }

	  demandeCommencerJeu() {
	    canalLobby.envoyer(this.room, 'demandeCommencerJeu')
	  }

}

/* END OF COMPILED CODE */

// You can write more code here
